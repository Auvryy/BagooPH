<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Rules\ApplicationText;
use App\Services\AccountRestrictionService;
use App\Services\ProductModerationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class ProductModerationController extends Controller
{
    public function show(Request $request, Product $product, ProductModerationService $moderation): Response
    {
        return Inertia::render('Admin/ProductModeration', [
            'subject' => $moderation->presentation($request->user(), $product),
            'endpoint' => $request->getPathInfo(),
            'backUrl' => $request->is('admin/*') ? '/admin/products' : '/products',
        ]);
    }

    public function store(Request $request, Product $product, ProductModerationService $moderation): RedirectResponse|JsonResponse
    {
        $decision = $moderation->decide($request->user(), $product, $request->all());
        if ($request->wantsJson()) {
            return response()->json(['decision_id' => $decision->id, 'message' => 'Product compliance decision recorded.']);
        }

        return back()->with('success', 'Product compliance decision recorded.');
    }

    public function bulk(Request $request, ProductModerationService $moderation, AccountRestrictionService $governance): JsonResponse
    {
        $actor = $governance->currentActor($request->user());
        if (is_string($request->input('reason'))) {
            $request->merge(['reason' => trim(\Normalizer::normalize($request->input('reason'), \Normalizer::FORM_KC), ' ')]);
        }
        $validated = $request->validate([
            'action' => 'required|in:remove,reinstate',
            'reason' => ['bail', 'required', 'string', new ApplicationText('notes', 5, 1000)],
            'items' => 'required|array|min:1|max:50',
            'items.*.id' => 'required|integer|min:1|distinct',
            'items.*.source_token' => 'required|string|regex:/\A[a-f0-9]{64}\z/',
            'status' => 'prohibited', 'price' => 'prohibited', 'stock' => 'prohibited',
            'shop_id' => 'prohibited', 'category_id' => 'prohibited', 'actor_id' => 'prohibited',
            'compliance_restricted' => 'prohibited', 'moderation_version' => 'prohibited',
        ]);

        $products = Product::whereIn('id', array_column($validated['items'], 'id'))->get()->keyBy('id');
        $results = [];
        $succeeded = 0;
        $conflicts = 0;
        $failed = 0;

        foreach ($validated['items'] as $item) {
            $id = (int) $item['id'];
            $product = $products->get($id);
            if (! $product) {
                $failed++;
                $results[] = ['id' => $id, 'name' => null, 'status' => 'failed', 'code' => 404, 'message' => 'Product listing was not found.'];
                continue;
            }

            try {
                $decision = $moderation->decide($actor, $product, [
                    'action' => $validated['action'],
                    'reason' => $validated['reason'],
                    'source_token' => $item['source_token'],
                ]);
                $succeeded++;
                $results[] = [
                    'id' => $id,
                    'name' => $product->name,
                    'status' => 'succeeded',
                    'decision_id' => $decision->id,
                    'message' => $validated['action'] === 'remove' ? 'Removed from new purchases.' : 'Compliance eligibility reinstated.',
                ];
            } catch (HttpResponseException $exception) {
                $response = $exception->getResponse();
                $code = $response->getStatusCode();
                $payload = method_exists($response, 'getData') ? $response->getData(true) : [];
                $message = $payload['message'] ?? 'The listing changed or cannot receive this action. Reload and try again.';
                if ($code === 409) {
                    $conflicts++;
                    $results[] = ['id' => $id, 'name' => $product->name, 'status' => 'conflict', 'code' => 409, 'message' => $message];
                } else {
                    $failed++;
                    $results[] = ['id' => $id, 'name' => $product->name, 'status' => 'failed', 'code' => $code, 'message' => $message];
                }
            } catch (ValidationException $exception) {
                $failed++;
                $results[] = ['id' => $id, 'name' => $product->name, 'status' => 'failed', 'code' => 422, 'message' => implode(' ', $exception->validator->errors()->all())];
            } catch (HttpExceptionInterface $exception) {
                if ($exception->getStatusCode() === 403) {
                    throw $exception;
                }
                $code = $exception->getStatusCode();
                if ($code === 409) {
                    $conflicts++;
                    $results[] = ['id' => $id, 'name' => $product->name, 'status' => 'conflict', 'code' => 409, 'message' => $exception->getMessage()];
                } else {
                    $failed++;
                    $results[] = ['id' => $id, 'name' => $product->name, 'status' => 'failed', 'code' => $code, 'message' => $exception->getMessage()];
                }
            }
        }

        $status = $succeeded > 0 ? 200 : ($conflicts > 0 ? 409 : 422);
        $label = $validated['action'] === 'remove' ? 'restricted' : 'reinstated';
        $message = $failed + $conflicts === 0
            ? "{$succeeded} product".($succeeded === 1 ? '' : 's')." {$label}."
            : "{$succeeded} succeeded, {$conflicts} conflict".($conflicts === 1 ? '' : 's').", {$failed} failed.";

        return response()->json([
            'message' => $message,
            'succeeded_count' => $succeeded,
            'conflict_count' => $conflicts,
            'failed_count' => $failed,
            'results' => $results,
        ], $status);
    }
}
