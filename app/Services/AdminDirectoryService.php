<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Product;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class AdminDirectoryService
{
    public function users(array $input, string $path): array
    {
        $filters = Validator::make($input, [
            'search' => 'nullable|string|max:100',
            'role' => ['nullable', Rule::enum(UserRole::class)],
            'status' => ['nullable', 'in:active,suspended,restricted,closed,pending_approval'],
            'kyc_status' => ['nullable', 'in:pending_approval,approved,rejected,none'],
            'sort' => ['nullable', 'in:newest,name_asc,name_desc,status'],
            'page' => ['nullable', 'integer', 'min:1', 'max:1000000', 'regex:/^[1-9][0-9]*$/D'],
        ])->validate();

        return [
            'users' => function () use ($filters, $path) {
                $query = User::query();
                if (! empty($filters['role'])) {
                    $query->where('role', $filters['role']);
                }
                if (! empty($filters['status'])) {
                    $query->where('status', $filters['status']);
                }
                if (! empty($filters['kyc_status'])) {
                    $filters['kyc_status'] === 'none'
                        ? $query->whereNull('kyc_status')
                        : $query->where('kyc_status', $filters['kyc_status']);
                }
                if (($filters['search'] ?? '') !== '') {
                    $search = '%'.$filters['search'].'%';
                    $query->where(fn ($row) => $row->where('name', 'like', $search)->orWhere('email', 'like', $search));
                }
                $sort = $filters['sort'] ?? 'newest';
                if ($sort === 'name_asc') {
                    $query->orderBy('name')->orderBy('id');
                } elseif ($sort === 'name_desc') {
                    $query->orderByDesc('name')->orderByDesc('id');
                } elseif ($sort === 'status') {
                    $query->orderBy('status')->orderBy('name');
                }

                // The directory needs no shop, identity evidence or full account payload.
                return $this->paginate($query, $filters, $path, ['id', 'name', 'email', 'role', 'phone', 'city', 'status', 'kyc_status']);
            },
            'filters' => array_filter([
                'search' => $filters['search'] ?? '',
                'role' => $filters['role'] ?? '',
                'status' => $filters['status'] ?? '',
                'kyc_status' => $filters['kyc_status'] ?? '',
                'sort' => ($filters['sort'] ?? 'newest') !== 'newest' ? $filters['sort'] : '',
            ], static fn (string $value): bool => $value !== ''),
            'activityBaseUrl' => $path,
        ];
    }

    public function products(array $input, string $path): array
    {
        $filters = Validator::make($input, [
            'page' => ['nullable', 'integer', 'min:1', 'max:1000000', 'regex:/^[1-9][0-9]*$/D'],
            'search' => ['nullable', 'string', 'max:100'],
            'shop' => ['nullable', 'integer', 'min:1'],
            'category' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'in:active,draft'],
            'compliance' => ['nullable', 'in:allowed,restricted'],
            'stock' => ['nullable', 'in:out,low'],
        ])->validate();
        // Filters narrow the list so admins never page through every listing to find one.
        $query = Product::with(['shop:id,name', 'category:id,name'])
            ->when(filled($filters['search'] ?? null), fn (Builder $q) => $q->where('name', 'like', '%'.addcslashes(trim($filters['search']), '%_\\').'%'))
            ->when(filled($filters['shop'] ?? null), fn (Builder $q) => $q->where('shop_id', (int) $filters['shop']))
            ->when(filled($filters['category'] ?? null), fn (Builder $q) => $q->where('category_id', (int) $filters['category']))
            ->when(filled($filters['status'] ?? null), fn (Builder $q) => $q->where('status', $filters['status']))
            ->when(($filters['compliance'] ?? null) === 'restricted', fn (Builder $q) => $q->where('compliance_restricted', true))
            ->when(($filters['compliance'] ?? null) === 'allowed', fn (Builder $q) => $q->where('compliance_restricted', false))
            ->when(($filters['stock'] ?? null) === 'out', fn (Builder $q) => $q->where('stock', '<=', 0))
            ->when(($filters['stock'] ?? null) === 'low', fn (Builder $q) => $q->whereBetween('stock', [1, 5]));

        return [
            'products' => function () use ($filters, $path, $query) {
                $paginator = $this->paginate($query, $filters, $path,
                    ['id', 'name', 'shop_id', 'category_id', 'stock', 'price', 'status', 'compliance_restricted']);
                $ids = $paginator->getCollection()->pluck('id')->all();
                if ($ids !== []) {
                    $fullProducts = Product::whereIn('id', $ids)->get()->keyBy('id');
                    $moderation = app(ProductModerationService::class);
                    $governance = app(AccountRestrictionService::class);
                    $paginator->through(function (Product $row) use ($fullProducts, $moderation, $governance): array {
                        $full = $fullProducts->get($row->id);
                        $state = $full ? $moderation->state($full) : null;

                        return [
                            ...$row->toArray(),
                            'source_token' => $state ? $governance->token($state) : null,
                            'moderation_actions' => $full ? $moderation->actions($full) : [],
                            'moderation_eligible' => $state ? ($state['shop_eligible'] && $state['category_eligible']) : false,
                        ];
                    });
                }

                return $paginator;
            },
            'filters' => array_intersect_key($filters, array_flip(['search', 'shop', 'category', 'status', 'compliance', 'stock'])),
            'shops' => fn () => Shop::query()->orderBy('name')->get(['id', 'name']),
            'categories' => fn () => Category::query()->orderBy('name')->get(['id', 'name']),
            'moderationBaseUrl' => $path,
        ];
    }

    private function paginate(Builder $query, array $filters, string $path, array $columns): LengthAwarePaginator
    {
        $total = (clone $query)->count();
        $page = min((int) ($filters['page'] ?? 1), max(1, (int) ceil($total / 15)));
        $rows = $query->orderByDesc('created_at')->orderByDesc('id')->forPage($page, 15)->get($columns);

        return (new LengthAwarePaginator($rows, $total, 15, $page, ['path' => $path]))
            ->appends(array_filter($filters, fn ($value, $key) => $key !== 'page' && $value !== null && $value !== '', ARRAY_FILTER_USE_BOTH));
    }
}
