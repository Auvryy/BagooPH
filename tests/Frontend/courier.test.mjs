import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInertiaApp } from '@inertiajs/react';

const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
after(() => rmSync(temporary, { recursive: true, force: true }));
const bundle = buildSync({
    stdin: {
        contents: `export * from '@/utils/courier';
            export * from '@/utils/codCash';
            export * from '@/utils/riderCompany';
            export * from '@/Components/CompanyAssignmentOffer';
            export { default as Deliveries } from '@/Pages/Courier/Deliveries';
            export { default as WaybillCamera } from '@/Components/WaybillCamera';
            export { default as Profile } from '@/Pages/Courier/Profile';
            export { default as Trips } from '@/Pages/Courier/Earnings';
            export { default as DeliveryEarnings } from '@/Pages/Finance/DeliveryEarnings';
            export { default as Messages } from '@/Pages/Courier/Messages';
            export { CourierDutySwitch } from '@/Components/CourierDutyControl';
            export { CourierSidebarToggle } from '@/Components/CourierSidebar';
            export { default as CompanyRiderIntake } from '@/Components/CompanyRiderIntake';
            export { default as CourierCompanyRequests } from '@/Components/CourierCompanyRequests';`,
        resolveDir: resolve(import.meta.dirname, '../..'), loader: 'tsx',
    },
    bundle: true, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', write: false,
    loader: { '.css': 'empty' },
});
const bundlePath = join(temporary, 'courier.mjs');
writeFileSync(bundlePath, bundle.outputFiles[0].text);
const ui = await import(pathToFileURL(bundlePath).href);
const scope = { company: 'Bagoo Dispatch', hub: 'Assigned Bayan Hub', hubCode: 'BH-TEST', isAssigned: true, isOperational: true };
const auth = { user: { id: 5, name: 'Ana Rider', email: 'rider@bagoo.test', role: 'courier' } };
async function renderPage(Component, name, props, shared = {}) {
    let view;
    const result = await createInertiaApp({
        page: { component: `Courier/${name}`, props: { ...props, auth, flash: {}, cartCount: 0, ...shared }, url: '/courier/deliveries', version: null },
        resolve: () => Component,
        setup: ({ App, props: appProps }) => { view = createElement(App, appProps); return view; },
        render: () => renderToStaticMarkup(view),
    });
    return result.body;
}
function directionDestinations(html) {
    return [...new Set([...html.matchAll(/href="(https:\/\/www\.google\.com\/maps\/dir\/[^\"]+)"/g)]
        .map((match) => new URL(match[1].replaceAll('&amp;', '&')).searchParams.get('destination')))];
}

test('rider earnings show original receipt references, separate cash holds and virtual release status', async () => {
    const html = await renderPage(ui.Trips, 'Earnings', { scope, isOnline: true,
        summary: { completedDeliveries: 1, completedToday: 1 }, trips: [],
        earningsSummary: { confirmed_cents: '3500', pending_cents: '3500' },
        shift: { held_cents: 33900, can_close: false, pending_handovers: 1, unresolved_differences: 0 },
        earningEntries: [{ id: '1', order_number: 'ORDER-COD', role: 'delivery', amount_cents: 3500, released: false, virtual_only: false, source_reference: 'CP-ORIGINAL-COD' },
            { id: '2', order_number: 'ORDER-WALLET', role: 'delivery', amount_cents: 3500, released: true, virtual_only: true, source_reference: 'CP-ORIGINAL-WALLET' }],
    });
    assert.match(html, /Receipt: CP-ORIGINAL-COD/);
    assert.match(html, /Receipt: CP-ORIGINAL-WALLET/);
    assert.match(html, /Awaiting hub cash receipt/);
    assert.match(html, /Virtual/);
    assert.match(html, /Recorded COD still held: ₱339\.00/);
    assert.match(html, /COD cash handovers/);
});

test('company earnings expose the original receipt on both layouts and escape retained references', async () => {
    const previous = globalThis.route;
    globalThis.route = name => name ? `/${name.replaceAll('.', '/')}` : { current: () => false, has: () => true };
    try {
        const html = await renderPage(ui.DeliveryEarnings, 'DeliveryEarnings', { summary: { confirmed_cents: '3500', pending_cents: '0' },
            entries: { data: [{ id: '1', order_number: 'ORDER-COD', tracking_number: 'BGO-ORIGINAL', role: 'company', pool: 'shipping',
                amount_cents: 3500, net_amount_cents: 3500, status: 'Released', virtual_only: false,
                source_reference: 'CP-<retained>', earned_at: '2026-11-12T01:00:00Z' }], links: [] } },
            { auth: { user: { id: 4, name: 'Company Owner', role: 'logistics' } } });
        assert.equal((html.match(/Receipt: CP-&lt;retained&gt;/g) ?? []).length, 2);
        assert.doesNotMatch(html, /<retained>/);
        assert.match(html, /Released earnings are recorded entitlements/);
    } finally { if (previous === undefined) delete globalThis.route; else globalThis.route = previous; }
});
const companyPage = (data = [], extra = {}) => ({ data, current_page: 1, last_page: 1, total: data.length, prev_page_url: null, next_page_url: null, ...extra });
const sharedRider = { name: 'Ana Rider', email: 'rider@bagoo.test', phone: '09171234567', city: 'Santa Cruz', province: 'Laguna', vehicle_type: 'motorcycle', approval_status: 'approved' };
const acceptingCompany = { id: '3', name: 'Bagoo Local Fleet', logo: null, intake_version: 1, areas: [{ city: 'Santa Cruz', province: 'Laguna' }] };
const joining = (extra = {}) => ({ available: true, can_apply: true, blocked_reason: null,
    filters: { company_search: '', company_province: '', company_page: 1, request_page: 1 }, provinces: ['Laguna'],
    companies: companyPage([acceptingCompany]), requests: companyPage(), sharing_summary: sharedRider,
    request_token: '00000000-0000-4000-8000-000000000003', ...extra });

test('company notes preserve meaningful Unicode and multiline text within normalized boundaries', () => {
    for (const note of ['', '   ', 'abcde', ' abcde ', "Weekdays\r\nSanta Cruz", "O’Neil's preferred area", 'a'.repeat(500), '𐐀'.repeat(500)]) {
        assert.equal(ui.companyTextError(note, 5, 500), undefined);
    }
    assert.match(ui.companyTextError('abcd', 5, 500), /5–500/);
    assert.match(ui.companyTextError('0', 5, 500), /5–500/);
    assert.equal(ui.companyTextError('0', 1, 100), undefined);
    assert.equal(ui.companyTextError('00000', 5, 500), undefined);
    assert.match(ui.companyTextError('a'.repeat(501), 5, 500), /500/);
    assert.match(ui.companyTextError('ﬃ'.repeat(167), 5, 500), /5–500/);
});
test('company feedback rejects hidden controls and markup before and after normalization', () => {
    for (const note of ["\0Valid note", "Valid\t note", "Valid\rnote", "Hidden\u200b note", '<script>text</script>', '＜script＞text＜/script＞', 'javascript: text', 'onload=example', '---', '\u00a0']) {
        assert.match(ui.companyTextError(note, 5, 500), /plain text/);
    }
    assert.equal(ui.companyTextError('Bagoo_%', 1, 100), undefined);
    assert.equal(ui.companyTextError('a'.repeat(100), 1, 100), undefined);
    assert.match(ui.companyTextError('a'.repeat(101), 1, 100), /100/);
});
test('company area copy uses only recorded localities and never invents coverage', () => {
    assert.equal(ui.companyAreas([{ city: 'Santa Cruz', province: 'Laguna' }, { city: 'Santa Cruz', province: 'Laguna' }]), 'Santa Cruz, Laguna');
    assert.equal(ui.companyAreas([{ city: null, province: 'Laguna' }]), 'Laguna');
    assert.equal(ui.companyAreas([{ city: null, province: null }]), 'Service locality not recorded');
});
test('unassigned riders reach company requests in the active Assignment section of Profile', async () => {
    const html = await renderPage(ui.Profile, 'Profile', {
        rider: { ...sharedRider, email_verified_at: '2026-10-14T00:00:00Z', account_status: 'active', kyc_status: 'approved' },
        assignment: { company: null, hub: null, hub_code: null, barangay: null }, vehicle: {},
        scope: { company: null, hub: null, hubCode: null, isAssigned: false, isOperational: false },
        isOnline: false, initialTab: 'assignment', companyJoining: joining(),
    });
    assert.match(html, /aria-pressed="true" aria-controls="profile-assignment"/);
    assert.match(html, /<section id="profile-assignment" aria-labelledby="profile-assignment-title">/);
    assert.match(html, /Bagoo Local Fleet/);
    assert.match(html, /Request to join/);
    assert.match(html, /My requests/);
    assert.match(html, /Service province/);
    assert.doesNotMatch(html, /Company joined|Accept offer|Apply as buyer/);
});
test('a pending company request hides fresh application controls and retains its owned history', async () => {
    const request = { id: '9', reference: 'RC-TEST', company: { id: '3', name: 'Bagoo Local Fleet' }, status: 'pending', version: 1,
        note: 'Available weekdays.', shared_profile: sharedRider, sharing_acknowledged: true,
        submitted_at: '2026-10-14T00:00:00Z', withdrawn_at: null, can_withdraw: true, withdrawal_token: '00000000-0000-4000-8000-000000000009' };
    const html = await renderPage(ui.CourierCompanyRequests, 'CompanyRequests', { workspace: joining({ can_apply: false,
        blocked_reason: 'You already have a pending request.', companies: companyPage(), requests: companyPage([request]) }) });
    assert.match(html, /already have a pending request/);
    assert.match(html, /Withdraw request/);
    assert.match(html, /Shared profile/);
    assert.doesNotMatch(html, /id="rider-company-search"|Request to join/);
});
test('an empty company directory and unavailable schema have honest recovery copy', async () => {
    const empty = await renderPage(ui.CourierCompanyRequests, 'CompanyRequests', { workspace: joining({ companies: companyPage() }) });
    assert.match(empty, /No companies accepting requests/);
    assert.match(empty, /No company requests yet/);
    assert.doesNotMatch(empty, /Request to join/);
    const unavailable = await renderPage(ui.CourierCompanyRequests, 'CompanyRequests', { workspace: { available: false } });
    assert.match(unavailable, /Company requests unavailable/);
    assert.doesNotMatch(unavailable, /Request to join|Submit request/);
});
test('company intake starts paused, exposes no fake approval action and is absent for handlers', async () => {
    const originalRoute = globalThis.route;
    globalThis.route = (name) => name === 'hub.network' ? '/hub/network' : '/hub/rider-request-intake';
    try {
        const html = await renderPage(ui.CompanyRiderIntake, 'CompanyIntake', { workspace: { available: true, enabled: false,
            version: 0, history_available: true, has_eligible_hub: true, request_token: '00000000-0000-4000-8000-000000000003', requests: companyPage() } });
        assert.match(html, /Requests paused/);
        assert.match(html, /No pending rider requests/);
        assert.match(html, /type="submit" disabled=""/);
        assert.doesNotMatch(html, /Approve request|Send offer|Hire rider/);
        const handler = await renderPage(ui.CompanyRiderIntake, 'CompanyIntake', { workspace: null });
        assert.doesNotMatch(handler, /Accept new rider requests/);
    } finally { if (originalRoute === undefined) delete globalThis.route; else globalThis.route = originalRoute; }
});
test('missing intake history disables settings and missing facility copy prevents implied coverage', async () => {
    const originalRoute = globalThis.route;
    globalThis.route = (name) => name === 'hub.network' ? '/hub/network' : '/hub/rider-request-intake';
    try {
        const html = await renderPage(ui.CompanyRiderIntake, 'CompanyIntake', { workspace: { available: true, enabled: true,
            version: 2, history_available: false, has_eligible_hub: false, request_token: '00000000-0000-4000-8000-000000000003', requests: companyPage() } });
        assert.match(html, /saved intake decision needs review/);
        assert.match(html, /needs an eligible facility/);
        const checkbox = html.match(/<input\b[^>]*type="checkbox"[^>]*>/)?.[0];
        assert.ok(checkbox);
        assert.match(checkbox, /disabled=""/);
        assert.match(checkbox, /checked=""/);
        assert.match(html, /type="submit" disabled=""/);
        assert.doesNotMatch(html, />Accepting requests</);
        const waiting = await renderPage(ui.CompanyRiderIntake, 'CompanyIntake', { workspace: { available: true, enabled: true,
            version: 2, history_available: true, has_eligible_hub: false, request_token: '00000000-0000-4000-8000-000000000003', requests: companyPage() } });
        assert.match(waiting, />Facility needed</);
        assert.doesNotMatch(waiting, />Accepting requests</);
    } finally { if (originalRoute === undefined) delete globalThis.route; else globalThis.route = originalRoute; }
});
const pickup = {
    id: 1, trackingNumber: 'BGO-PICKUP', orderNumber: 'BGO-ORDER', status: 'assigned_pickup', itemCount: 2,
    items: [{ name: 'Canvas tote bag', quantity: 2 }],
    merchant: { name: 'Seller store', address: 'Seller road, Laguna', phone: '09171234567' },
    originHub: { name: 'Origin Bayan Hub', address: 'Origin hub road', latitude: 14.1, longitude: 121.2 },
    assignedAt: null, nextAction: 'confirm_pickup', canMessage: true,
};
const finalMile = {
    id: 2, trackingNumber: 'BGO-DROP', orderNumber: 'BGO-ORDER', status: 'assigned_to_rider',
    items: [{ name: 'Linen shirt', quantity: 1 }], itemCount: 1,
    recipient: { name: 'Saved recipient', address: 'Saved buyer road', latitude: 14.5, longitude: 121.6, phone: '+639171234567' },
    destinationHub: { name: 'Destination Bayan Hub', address: 'Destination hub road', latitude: 14.3, longitude: 121.4 },
    payment: { method: 'COD', codAmount: 950.12, codAmountCents: 95012 }, assignedAt: null, nextAction: 'start_delivery', canMessage: true,
};

test('duty switch exposes the saved state and keeps its white thumb inside the track', () => {
    for (const isOnline of [false, true]) {
        const html = renderToStaticMarkup(createElement(ui.CourierDutySwitch, { isOnline, onChange() {} }));
        assert.match(html, /role="switch" aria-label="Rider duty"/);
        assert.match(html, new RegExp(`aria-checked="${isOnline}"`));
        assert.match(html, isOnline ? />On duty</ : />Off duty</);
        assert.doesNotMatch(html, /disabled=""/);
        const viewport = html.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
        const thumb = html.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="#FFFFFF"/);
        assert.ok(viewport && thumb, 'The track must contain a visible white thumb');
        const [, width, height] = viewport.map(Number);
        const [, x, y, radius] = thumb.map(Number);
        assert.ok(radius > 0 && x - radius >= 0 && x + radius <= width && y - radius >= 0 && y + radius <= height);
        assert.equal(x > width / 2, isOnline, 'The thumb must agree with the saved duty state');
    }
});
test('pending duty updates disable the switch while preserving the saved state', () => {
    const html = renderToStaticMarkup(createElement(ui.CourierDutySwitch, { isOnline: true, busy: true, onChange() {} }));
    assert.match(html, /aria-checked="true" aria-busy="true" disabled=""/);
    assert.match(html, />Updating…</);
});
test('compact chat duty control retains its accessible state and status text', () => {
    const html = renderToStaticMarkup(createElement(ui.CourierDutySwitch, { isOnline: false, compact: true, onChange() {} }));
    assert.match(html, /role="switch" aria-label="Rider duty" aria-checked="false"/);
    assert.match(html, /class="text-xs font-semibold sm:hidden">Off</);
    assert.match(html, /class="hidden sm:inline">Off duty</);
    assert.match(html, /viewBox="0 0 40 24"/);
});

test('sidebar controls expose their target and support reopening in desktop and mobile modes', () => {
    for (const mobile of [false, true]) {
        let open = false;
        const onClick = () => { open = !open; };
        for (const expanded of [false, true, false]) {
            const control = ui.CourierSidebarToggle({ open, mobile, onClick });
            const html = renderToStaticMarkup(control);
            assert.equal(open, expanded);
            assert.match(html, new RegExp(`aria-expanded="${expanded}"`));
            assert.match(html, new RegExp(`aria-controls="${mobile ? 'rider-mobile-sidebar' : 'rider-sidebar'}"`));
            assert.match(html, new RegExp(`aria-label="${mobile ? expanded ? 'Close sidebar' : 'Open sidebar' : expanded ? 'Collapse sidebar' : 'Expand sidebar'}"`));
            if (mobile) assert.match(html, /aria-haspopup="dialog"/);
            else assert.doesNotMatch(html, /aria-haspopup/);
            control.props.onClick();
        }
    }
});

test('portal navigation stays on the root or courier subdomain path', () => {
    assert.equal(ui.courierPath('/profile/account', 'bagoo.test'), '/courier/profile/account');
    assert.equal(ui.courierPath('/profile/password', 'courier.bagoo.test'), '/profile/password');
    assert.equal(ui.courierPath('messages', 'courier.localhost'), '/messages');
    assert.equal(ui.courierPath('/deliveries', 'localhost'), '/courier/deliveries');
});
test('dashboard renders one sidebar hamburger and keeps it outside the sliding sidebar', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: true, queues: { pickupTasks: [pickup] } });
    const sidebar = html.match(/<aside\b[^]*?<\/aside>/)?.[0];
    assert.ok(sidebar);
    assert.equal([...html.matchAll(/class="[^"\n]*\blucide-menu\b/g)].length, 1);
    assert.doesNotMatch(sidebar, /aria-label="(?:Open|Close|Collapse|Expand) sidebar"/);
    assert.match(html.slice(html.indexOf('</aside>')), /aria-controls="rider-mobile-sidebar"/);
    for (const page of ['deliveries', 'earnings', 'messages', 'profile']) {
        assert.match(sidebar, new RegExp(`href="/courier/${page}"`));
    }
});
test('directions reject absent or invalid coordinates without inventing a pin', () => {
    assert.equal(ui.directionsUrl({ name: 'Hub', code: 'BH-TEST' }), null);
    assert.equal(ui.directionsUrl({ latitude: null, longitude: null }), null);
    assert.equal(ui.directionsUrl({ address: '   ', latitude: NaN, longitude: Infinity }), null);
    assert.equal(new URL(ui.directionsUrl({ latitude: 0, longitude: 0 })).searchParams.get('destination'), '0,0');
    assert.equal(new URL(ui.directionsUrl({ address: 'Saved street', latitude: 91, longitude: 181 })).searchParams.get('destination'), 'Saved street');
});
test('address fallback is encoded as one destination parameter', () => {
    const address = 'Block 2 & Gate #3, Laguna?api=invalid';
    const url = new URL(ui.directionsUrl({ address }));
    assert.equal(url.searchParams.get('destination'), address);
    assert.equal(url.searchParams.get('api'), '1');
    assert.equal(url.searchParams.get('dir_action'), 'navigate');
    assert.equal([...url.searchParams].length, 3);
});
test('street map rejects missing, nonnumeric, and unprojectable pins', () => {
    for (const place of [{}, { latitude: null, longitude: null }, { latitude: '14', longitude: 121 }, { latitude: 86, longitude: 121 }, { latitude: 14, longitude: Infinity }]) {
        assert.equal(ui.courierMapCoordinates(place), null);
    }
    assert.deepEqual(ui.courierMapCoordinates({ latitude: 0, longitude: 0 }), [0, 0]);
    assert.deepEqual(ui.courierMapCoordinates({ latitude: 14.5, longitude: 121.6 }), [14.5, 121.6]);
});
test('map selection survives refreshed objects, falls back after removal, and clears on an empty queue', () => {
    const jobs = [{ key: 'pickup-1' }, { key: 'pickup-2' }];
    assert.equal(ui.selectCourierMapJob(jobs, 'pickup-2'), jobs[1]);
    const refreshed = jobs.map((job) => ({ ...job }));
    assert.equal(ui.selectCourierMapJob(refreshed, 'pickup-2'), refreshed[1]);
    assert.equal(ui.selectCourierMapJob([jobs[0]], 'pickup-2'), jobs[0]);
    assert.equal(ui.selectCourierMapJob([], 'pickup-2'), null);
});
test('telephone links and recorded display values have truthful missing states', () => {
    assert.equal(ui.telephoneUrl('+63 917 123 4567'), 'tel:+639171234567');
    assert.equal(ui.telephoneUrl('not provided'), null);
    assert.equal(ui.telephoneUrl('123'), null);
    assert.equal(ui.courierDate('invalid'), 'Not recorded');
    assert.equal(ui.courierMoney(null), 'Amount not provided');
    assert.equal(ui.courierMoney(Infinity), 'Amount not provided');
    assert.match(ui.courierDate('2026-10-02T18:00:00Z'), /Oct 3, 2026/);
});
test('rider greetings and initials use the actual name and Philippine time', () => {
    assert.equal(ui.courierInitials('  Ana Maria Reyes  '), 'AR');
    assert.equal(ui.courierInitials('Érica'), 'É');
    assert.equal(ui.courierInitials(null), 'R');
    assert.equal(ui.courierGreeting('Ana Rider', new Date('2026-10-04T01:00:00Z')), 'Good morning, Ana.');
    assert.equal(ui.courierGreeting('Ana Rider', new Date('2026-10-04T05:00:00Z')), 'Good afternoon, Ana.');
    assert.equal(ui.courierGreeting('Ana Rider', new Date('2026-10-04T12:00:00Z')), 'Good evening, Ana.');
    assert.equal(ui.courierGreeting(null, new Date('2026-10-04T16:00:00Z')), 'Good morning.');
});
test('activity groups records at Philippine midnight and excludes invalid, future, and older records', () => {
    const now = new Date('2026-10-05T03:00:00Z');
    const records = Object.freeze([
        { deliveredAt: '2026-10-04T16:00:00Z' },
        { deliveredAt: '2026-10-04T15:59:59Z' },
        { deliveredAt: '2026-09-28T02:00:00Z' },
        { deliveredAt: '2026-10-05T04:00:00Z' },
        { deliveredAt: 'invalid' },
        { deliveredAt: null },
    ].map(Object.freeze));
    const week = ui.courierActivitySeries(records, 7, now);
    assert.equal(week.length, 7);
    assert.equal(week[0].key, '2026-09-29');
    assert.equal(week[6].key, '2026-10-05');
    assert.equal(week[6].count, 1);
    assert.equal(week[5].count, 1);
    assert.equal(week.reduce((total, day) => total + day.count, 0), 2);
    const fortnight = ui.courierActivitySeries(records, 14, now);
    assert.equal(fortnight.length, 14);
    assert.equal(fortnight.find(day => day.key === '2026-09-28').count, 1);
    assert.equal(fortnight.reduce((total, day) => total + day.count, 0), 3);
    assert.ok(ui.courierActivitySeries([], 7, now).every(day => day.count === 0));
});
test('task queues use returned work counts and recent records without inventing earnings or goals', async () => {
    const record = { id: 10, trackingNumber: 'BGO-RECENT', orderNumber: 'BGO-OLD', recipientName: 'Actual recipient', deliveryAddress: 'Recorded street', paymentMethod: 'COD', destinationHub: scope.hub, deliveredAt: '2026-10-03T02:00:00Z' };
    const html = await renderPage(ui.Deliveries, 'Deliveries', {
        scope, isOnline: true,
        stats: { availablePickups: 27, activePickups: 3, activePickupLimit: 5, finalMileTasks: 2, completedToday: 12 },
        queues: { pickupTasks: [pickup], recentActivity: [record] },
    });
    assert.match(html, /Available to claim/);
    assert.match(html, />27</);
    assert.match(html, /Assigned to you/);
    assert.match(html, />1</);
    assert.match(html, /aria-label="Claimed pickup capacity in use" aria-valuemin="0" aria-valuemax="5" aria-valuenow="3"/);
    assert.match(html, /2 slots free/);
    assert.match(html, />12 today</);
    assert.match(html, /Your latest 10 delivery records at this hub/);
    assert.match(html, /Recent deliveries[^]*BGO-RECENT[^]*Actual recipient[^]*Recorded street/);
    assert.doesNotMatch(html, /Today.s earnings|Rider rating|bonus|Estimated arrival|Live GPS|Online time/);
});
test('parcel selection preserves queue order and current-stop contact restrictions', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', {
        scope, isOnline: true,
        queues: { finalMileTasks: [finalMile, { ...finalMile, id: 8, trackingNumber: 'BGO-SECOND' }, { ...finalMile, id: 5, trackingNumber: 'BGO-THIRD' }] },
    });
    const keys = [...html.matchAll(/<option value="(final_mile-\d+)"/g)].map(match => match[1]);
    assert.deepEqual(keys, ['final_mile-2', 'final_mile-8', 'final_mile-5']);
    assert.match(html, /id="rider-current-job"[^]*Delivery leg stops/);
    assert.match(html, /Destination Bayan Hub[^]*Current stop[^]*Saved buyer destination[^]*Next stop/);
    assert.doesNotMatch(html, /href="tel:|phase=final_mile/);
    assert.deepEqual(directionDestinations(html), ['14.3,121.4']);
});
test('missing COD amount remains missing and prepaid jobs do not show a cash amount', async () => {
    const missing = await renderPage(ui.Deliveries, 'Deliveries', { scope, queues: { finalMileTasks: [{ ...finalMile, payment: { method: 'COD', codAmount: null, codAmountCents: null } }] } });
    assert.match(missing, /COD amount unavailable · refresh tracking/);
    assert.doesNotMatch(missing, /₱0/);
    const prepaid = await renderPage(ui.Deliveries, 'Deliveries', { scope, queues: { finalMileTasks: [{ ...finalMile, payment: { method: 'PREPAID', codAmount: null, codAmountCents: null } }] } });
    assert.match(prepaid, /PREPAID · No COD due/);
    assert.doesNotMatch(prepaid, /Cash due at delivery|₱/);
});
test('claimed pickup shows seller directions and collection action', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: true, queues: { pickupTasks: [pickup] } });
    assert.match(html, /role="switch" aria-label="Rider duty" aria-checked="true"/);
    assert.deepEqual(directionDestinations(html), ['Seller road, Laguna']);
    assert.match(html, /Scan waybill · confirm pickup/);
    assert.match(html, /No usable saved pin/);
    assert.match(html, /Use address-based directions/);
    assert.match(html, /phase=pickup/);
    assert.doesNotMatch(html, /Cash due at delivery/);
});
test('collected pickup switches directions to origin intake and removes collection action', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: false, queues: { pickupTasks: [{ ...pickup, status: 'picked_up', nextAction: 'await_origin_hub_scan', retainedByCurrentCourier: true }] } });
    assert.deepEqual(directionDestinations(html), ['14.1,121.2']);
    assert.match(html, /Hub staff must scan it into custody/);
    assert.doesNotMatch(html, /confirm pickup/);
    assert.match(html, /Existing assigned parcels remain available/);
});
test('workspace separates confirmed custody from assignment and keeps product and parcel identity visible', async () => {
    const carryingPickup = { ...pickup, status: 'picked_up', nextAction: 'await_origin_hub_scan', retainedByCurrentCourier: true,
        trackingNumber: 'BGO-CARRY-PICKUP', orderNumber: 'ORDER-CARRY-PICKUP', items: [{ name: 'Cotton tote', quantity: 2 }] };
    const heldDelivery = { ...finalMile, status: 'delivery_failed', nextAction: 'return_to_hub', retainedByCurrentCourier: true, handoverHold: true,
        trackingNumber: 'BGO-HELD-DELIVERY', orderNumber: 'ORDER-HELD-DELIVERY', items: [{ name: 'Linen jacket', quantity: 1 }] };
    const assignedPickup = { ...pickup, status: 'assigned_pickup', nextAction: 'confirm_pickup', retainedByCurrentCourier: false,
        trackingNumber: 'BGO-ASSIGNED-PICKUP', orderNumber: 'ORDER-ASSIGNED-PICKUP', items: [{ name: 'Woven basket', quantity: 3 }] };
    const carrying = await renderPage(ui.Deliveries, 'Deliveries', { scope, queues: { pickupTasks: [carryingPickup, assignedPickup], finalMileTasks: [heldDelivery] } });
    assert.match(carrying, /You are carrying 1 collected pickup \(in custody\)/);
    assert.match(carrying, /Hub staff must scan it into custody/);
    assert.match(carrying, /View Pickups in Trips/);
    assert.match(carrying, /Linen jacket/);
    assert.match(carrying, /Carrying · recovery required/);
    assert.match(carrying, /Open handover recovery/);
    assert.match(carrying, /Woven basket/);
    assert.doesNotMatch(carrying, /Scan waybill · record delivery/);
    assert.match(carrying, /BGO-HELD-DELIVERY/);

    const tripsHtml = await renderPage(ui.Trips, 'Earnings', {
        scope,
        summary: { completedDeliveries: 0, completedToday: 0 },
        trips: [],
        wallet: { id: 1, balanceCents: 5000, heldCents: 0, maxFloatCents: 2000000, isLocked: false, isWarning: false },
        ledger: { entries: [], hasMore: false, nextCursor: null },
        carryingPickups: [carryingPickup],
    });
    assert.match(tripsHtml, /Pickups in Custody/);
    assert.match(tripsHtml, /Cotton tote/);
    assert.match(tripsHtml, /× 2/);
    assert.match(tripsHtml, /BGO-CARRY-PICKUP/);

    const assigned = await renderPage(ui.Deliveries, 'Deliveries', { scope, queues: { finalMileTasks: [{ ...finalMile, status: 'out_for_delivery', nextAction: 'complete_delivery', retainedByCurrentCourier: false, trackingNumber: 'BGO-REVIEW', items: [{ name: 'Ceramic cup', quantity: 1 }] }] } });
    assert.match(assigned, /aria-pressed="true"[^>]*>.*?Assigned to you/);
    assert.match(assigned, /Custody review/);
    assert.match(assigned, /Ceramic cup/);
    assert.match(assigned, /Custody review required before delivery/);
    assert.doesNotMatch(assigned, /Scan waybill · record delivery|Report failed attempt/);
});
test('available pickup cannot be claimed off duty or beyond capacity', async () => {
    for (const props of [{ isOnline: false }, { isOnline: true, stats: { activePickups: 5, activePickupLimit: 5 } }]) {
        const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, ...props, queues: { availablePickups: [{ ...pickup, nextAction: 'claim_pickup', canMessage: false }] } });
        assert.match(html, /<button[^>]+disabled=""[^>]*>Claim pickup<\/button>/);
        assert.doesNotMatch(html, /phase=pickup/);
    }
});
test('final-mile collection targets the destination hub with exact server COD', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: true, queues: { finalMileTasks: [finalMile] } });
    assert.deepEqual(directionDestinations(html), ['14.3,121.4']);
    assert.match(html, /Scan waybill · start delivery/);
    assert.match(html, /Map of Destination Bayan Hub/);
    assert.match(html, /aria-label="Zoom in"/);
    assert.match(html, /aria-label="Zoom out"/);
    assert.match(html, /₱950\.12/);
});
test('delivery leg uses the saved buyer pin and explains verified delivery completion', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: false, queues: { finalMileTasks: [{ ...finalMile, status: 'out_for_delivery', nextAction: 'complete_delivery', retainedByCurrentCourier: true }] } });
    assert.deepEqual(directionDestinations(html), ['14.5,121.6']);
    assert.match(html, /Scan waybill · record delivery/);
    assert.match(html, /Map of Saved buyer destination/);
    assert.match(html, /Verified delivery completes new orders automatically/);
    assert.match(html, /phase=final_mile/);
});
test('a return-to-hub route treats the buyer address as a reference until reassigned', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, queues: { finalMileTasks: [{ ...finalMile, status: 'delivery_failed', nextAction: 'return_to_hub', retainedByCurrentCourier: true }] } });
    assert.deepEqual(directionDestinations(html), ['14.3,121.4']);
    assert.match(html, /Saved buyer destination[^]*Reference only · if reassigned/);
    assert.doesNotMatch(html, /Saved buyer destination[^]*Next stop/);
    assert.match(html, /Return this parcel to the destination hub/);
});
test('unassigned dashboard presents an honest empty queue', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { queues: {}, scope: {}, isOnline: false });
    assert.match(html, /Hub not assigned/);
    assert.match(html, /logistics company and hub assignment is needed/);
    assert.doesNotMatch(html, /BH-LBN|100%|Operational/);
    assert.deepEqual(directionDestinations(html), []);
    assert.doesNotMatch(html, /id="rider-job-map"/);
});
test('an available pickup map is explicitly a preview and never a claimed job', async () => {
    const html = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: true, queues: { availablePickups: [{ ...pickup, nextAction: 'claim_pickup', canMessage: false }] } });
    assert.match(html, /Pickup preview/);
    assert.match(html, /Claim this pickup before collecting/);
    assert.doesNotMatch(html, /Your selected stop/);
});
test('history explains current scope and avoids unsupported performance and payout claims', async () => {
    const html = await renderPage(ui.Trips, 'Earnings', { scope, isOnline: true, summary: { completedDeliveries: 0, completedToday: 0 }, trips: [] });
    assert.match(html, /previous hub assignments are not included/);
    assert.match(html, /No completed trips yet/);
    assert.doesNotMatch(html, /Lifetime|100%|Drop Rate|Verified/);
});
test('profile uses real assignment, missing vehicle values, and same-portal forms', async () => {
    const html = await renderPage(ui.Profile, 'Profile', {
        scope, isOnline: false,
        rider: { name: 'Ana Rider', email: 'rider@bagoo.test', phone: null, email_verified_at: null, account_status: 'active', kyc_status: 'approved' },
        assignment: { company: scope.company, hub: scope.hub, hub_code: scope.hubCode, barangay: null },
        vehicle: { type: null, model: null, plate_number: null, fleet_status: null, license_number: null, registration_status: null },
    });
    assert.match(html, /Assigned Bayan Hub/);
    assert.match(html, /Contact details/);
    assert.match(html, /Verify.*email before making this change/);
    assert.doesNotMatch(html, /Verified Partner|Digital Pass|QR Code|Delete Account/);
});
test('message deep links select the correct parcel phase and show a labelled composer', async () => {
    const base = { delivery_id: 3, tracking_number: 'BGO-THREAD', order_number: null, last_message: null, last_time: null, unread_count: 0, messages: [] };
    const html = await renderPage(ui.Messages, 'Messages', {
        scope, isOnline: true, currentUserId: 5, selectedDeliveryId: 3, selectedPhase: 'final_mile',
        conversations: [
            { ...base, phase: 'pickup', can_send: false, participant: { id: 6, name: 'Seller', role: 'seller', shop_name: 'Seller store' } },
            { ...base, phase: 'final_mile', can_send: true, participant: { id: 7, name: 'Buyer recipient', role: 'buyer', shop_name: null } },
        ],
    });
    assert.match(html, /aria-label="Selected conversation"[^]*Buyer recipient/);
    assert.match(html, /aria-label="Back to conversations"/);
    assert.match(html, /Send message/);
    assert.doesNotMatch(html, /conversation is read-only/);
});

test('chat fills the workspace without a page heading, date chip, or floating parent card', async () => {
    const html = await renderPage(ui.Messages, 'Messages', {
        scope, isOnline: true, currentUserId: 5, selectedDeliveryId: 3, selectedPhase: 'pickup',
        conversations: [{ delivery_id: 3, tracking_number: 'BGO-CHAT', order_number: null, phase: 'pickup', can_send: true,
            participant: { id: 6, name: 'Seller Contact', role: 'seller', shop_name: null, avatar: '/images/contact.png' },
            last_message: 'Ready for pickup', last_time: null, unread_count: 1,
            messages: [{ id: 9, sender_id: 6, message: 'Ready for pickup', created_at: null }] }],
    });
    const main = html.match(/<main\b[^]*?<\/main>/)?.[0];
    assert.ok(main);
    assert.match(html, /courier-chat-layout min-h-0/);
    assert.match(main, /class="[^"]*flex min-h-0 flex-1 flex-col overflow-hidden"/);
    assert.doesNotMatch(main, /Delivery messages|<time|courier-panel|One parcel at a time/);
    assert.match(main, /data-chat-workspace="true"/);
    assert.match(main, /class="[^"]*min-h-0 flex-1[^"]*overflow-y-auto[^"]*" data-chat-scroll="contacts"/);
    assert.match(main, /class="[^"]*min-h-0 flex-1[^"]*overflow-y-auto[^"]*" data-chat-scroll="messages"/);
    assert.match(main, /<form[^>]*class="shrink-0 [^"]*" data-chat-composer="true"/);
    assert.match(main, /<textarea[^>]*rows="1"[^>]*maxLength="1000"[^>]*class="[^"]*max-h-24 resize-none"/);
    assert.match(main, /<label[^>]*for="rider-message"/);
    assert.match(main, /aria-label="Send message"/);
    assert.match(main, /src="\/images\/contact.png" alt="Seller Contact&#x27;s profile"/);
    assert.match(main, /aria-label="1 unread messages"/);
});

test('read-only and empty conversations stay honest and retain the contact identity fallback', async () => {
    const html = await renderPage(ui.Messages, 'Messages', {
        scope, isOnline: false, currentUserId: 5, selectedDeliveryId: 3,
        conversations: [{ delivery_id: 3, tracking_number: 'BGO-READONLY', order_number: null, phase: 'pickup', can_send: false,
            participant: { id: 6, name: 'Seller Contact', role: 'seller', shop_name: null, avatar: null },
            last_message: 'Collected', last_time: null, unread_count: 0,
            messages: [{ id: 9, sender_id: 5, message: 'Collected', created_at: null }] }],
    });
    assert.match(html, /conversation is read-only/);
    assert.match(html, /aria-label="Seller Contact&#x27;s profile initials">SC</);
    assert.doesNotMatch(html, /id="rider-message"|data-chat-composer/);
    const empty = await renderPage(ui.Messages, 'Messages', { scope, isOnline: false, currentUserId: 5, selectedDeliveryId: null, conversations: [] });
    assert.match(empty, /No delivery conversations/);
    assert.doesNotMatch(empty, /id="rider-message"|data-chat-composer|Delivery messages/);
});

test('profile cover, real account ID, and dedicated sections preserve editable and managed fields', async () => {
    const html = await renderPage(ui.Profile, 'Profile', {
        scope, isOnline: false,
        rider: { name: 'Ana Rider', email: 'rider@bagoo.test', phone: null, email_verified_at: null, account_status: 'active', kyc_status: 'approved' },
        assignment: { company: scope.company, hub: scope.hub, hub_code: scope.hubCode, barangay: null },
        vehicle: { type: null, model: null, plate_number: null, fleet_status: null, license_number: null, registration_status: null },
    });
    assert.match(html, /data-profile-cover="true"/);
    assert.match(html, /<h1[^>]*>Ana Rider<\/h1>/);
    assert.match(html, /Account ID<\/p><p[^>]*>#5<\/p>/);
    assert.match(html, /aria-label="Ana Rider&#x27;s profile initials">AR</);
    assert.match(html, /<section id="profile-information" aria-labelledby="profile-information-title">/);
    for (const key of ['information', 'edit', 'privacy', 'assignment', 'vehicle']) {
        assert.match(html, new RegExp(`aria-pressed="${key === 'information'}" aria-controls="profile-${key}"`));
        if (key !== 'information') assert.match(html, new RegExp(`<section id="profile-${key}" aria-labelledby="profile-${key}-title" hidden="">`));
    }
    const edit = html.match(/<section id="profile-edit"[^]*?<\/section><\/section>/)?.[0];
    const privacy = html.match(/<section id="profile-privacy"[^]*?<\/section><\/section>/)?.[0];
    assert.ok(edit && privacy);
    assert.match(edit, /id="rider-name"[^>]*required=""[^>]*minLength="2"[^>]*maxLength="100"/);
    assert.match(edit, /id="rider-phone" type="tel"/);
    assert.match(edit, /Save contact details/);
    assert.match(privacy, /Send verification email/);
    assert.match(privacy, /id="rider-password"[^>]*minLength="8"[^>]*maxLength="128"[^>]*disabled=""/);
    for (const key of ['assignment', 'vehicle']) {
        const managed = html.match(new RegExp(`<section id="profile-${key}"[^]*?<\/section><\/section>`))?.[0];
        assert.ok(managed);
        assert.doesNotMatch(managed, /<input|<form|<select/);
        assert.match(managed, /Not provided/);
    }
});

test('trips retain tracking details, payment filters, and bounded history pagination', async () => {
    const trips = Array.from({ length: 11 }, (_, index) => ({ id: index + 1, trackingNumber: `BGO-TRIP-${index + 1}`,
        orderNumber: 'BGO-ORDER', recipientName: 'Saved recipient', deliveryAddress: 'Saved buyer road',
        paymentMethod: 'COD', destinationHub: scope.hub, deliveredAt: null }));
    const html = await renderPage(ui.Trips, 'Earnings', { scope, isOnline: true, summary: { completedDeliveries: 11, completedToday: 2 }, trips });
    assert.match(html, /aria-label="Trip overview"/);
    assert.match(html, /Recorded deliveries/);
    assert.match(html, /Search deliveries/);
    assert.match(html, /option value="cod"/);
    assert.match(html, /option value="other"/);
    assert.equal([...html.matchAll(/aria-label="Copy tracking number BGO-TRIP-/g)].length, 10);
    assert.match(html, /Page 1 of 2/);
    assert.match(html, /COD handovers and payouts have separate receipts/);
    assert.doesNotMatch(html, /aria-label="Copy tracking number BGO-TRIP-11"/);
});

test('profile uses the stored avatar and enables password updates only for a verified email', async () => {
    const html = await renderPage(ui.Profile, 'Profile', {
        scope, isOnline: true,
        rider: { name: 'Ana Rider', email: 'rider@bagoo.test', phone: '+639171234567', email_verified_at: '2026-10-01T00:00:00Z', account_status: 'active', kyc_status: 'approved' },
        assignment: { company: scope.company, hub: scope.hub, hub_code: scope.hubCode, barangay: null },
        vehicle: { type: 'motorcycle', model: 'Stored model', plate_number: null, fleet_status: 'active', license_number: null, registration_status: 'approved' },
    }, { auth: { user: { ...auth.user, avatar: '/images/rider-profile.png' } } });
    assert.match(html, /src="\/images\/rider-profile.png" alt="Ana Rider&#x27;s profile"/);
    assert.match(html, /Email verified/);
    assert.doesNotMatch(html, /Send verification email/);
    const password = html.match(/<input id="rider-password"[^>]*>/)?.[0];
    assert.ok(password);
    assert.doesNotMatch(password, /disabled=""/);
    assert.match(html, /Stored model/);
});


test('cash previews keep centavos exact for tender, change and large valid amounts', () => {
    assert.equal(ui.cashInputCents('950.12'), 95012);
    assert.equal(ui.cashInputCents('1000.00') - ui.cashInputCents('49.88'), 95012);
    assert.equal(ui.cashInputCents('0.01'), 1);
    assert.equal(ui.cashInputCents('999999999.99'), 99999999999);
    assert.equal(ui.cashInputPesos(95012), '950.12');
    assert.equal(ui.cashInputPesos(1), '0.01');
});

test('cash previews reject ambiguous amounts and excess precision', () => {
    for (const value of ['', '-1', '1e2', '10.001', '1,000.00', ' 10', '01', '1000000000']) {
        assert.equal(ui.cashInputCents(value), null, value);
    }
});

const assignmentOffer = { id: '91', reference: 'RO-RETAINED', version: 2, hub_id: '4', vehicle_id: null, barangay: 'Poblacion',
    terms: 'Discuss the daily schedule.\nUse the recorded hub.', terms_hash: 'a'.repeat(64),
    assignment: { company: 'Bagoo Local Fleet', hub: 'Santa Cruz Hub', hub_code: 'SCZ-01', vehicle: 'Personal vehicle' },
    issued_at: '2026-10-15T04:00:00Z', expires_at: '2026-10-22T04:00:00Z' };
const offeredRequest = { id: '55', reference: 'RC-RETAINED', company: acceptingCompany, status: 'offered', effective_status: 'offered', version: 3,
    note: null, sharing_acknowledged: true, shared_profile: sharedRider, submitted_at: '2026-10-14T00:00:00Z', withdrawn_at: null,
    can_withdraw: true, can_accept: true, offer: assignmentOffer, decision_token: '00000000-0000-4000-8000-000000000009',
    offers: [{ ...assignmentOffer, id: '90', version: 1, terms: 'Earlier arrangement, retained for review.', state: 'superseded' }, { ...assignmentOffer, state: 'offered' }],
    decisions: [{ action: 'offered', reason: null, at: assignmentOffer.issued_at, offer_id: '91' }] };
test('rider assignment shows exact current terms, earlier versions and explicit acceptance controls', async () => {
    const html = await renderPage(ui.CourierCompanyRequests, 'CompanyRequests', { workspace: joining({ requests: companyPage([offeredRequest]) }) });
    assert.match(html, /Assignment offer · Version 2/);
    assert.match(html, /Discuss the daily schedule/);
    assert.match(html, /Earlier arrangement, retained for review/);
    assert.match(html, /Personal vehicle/);
    assert.match(html, /Accept assignment/);
    assert.match(html, /Decline offer/);
    assert.match(html, /reserves neither you nor a vehicle/);
    assert.doesNotMatch(html, /Employment contract|Automatically on duty/);
});
test('expiry, changed eligibility and accepted placement show truthful actions and distinct duty', async () => {
    for (const state of ['expired', 'accepted', 'declined', 'cancelled', 'rejected']) {
        const request = { ...offeredRequest, status: state, effective_status: state, can_accept: false, can_withdraw: false,
            accepted_at: state === 'accepted' ? '2026-10-15T05:00:00Z' : null };
        const html = await renderPage(ui.RiderAssignmentDecision, 'AssignmentDecision', { request });
        assert.doesNotMatch(html, /<button[^>]*>Accept assignment|<button[^>]*>Decline offer/);
        if (state === 'accepted') assert.match(html, /Go on duty separately when ready/);
    }
    const changed = await renderPage(ui.RiderAssignmentDecision, 'AssignmentDecision', { request: { ...offeredRequest, can_accept: false } });
    assert.match(changed, /disabled=""[^>]*>Accept assignment/);
    assert.match(changed, /Ask the company for a new offer/);
});
test('company request review shows its offer while roster retains actual placement and legacy provenance', async () => {
    const originalRoute = globalThis.route;
    globalThis.route = (name) => name === 'hub.network' ? '/hub/network' : '/hub/rider-request-intake';
    try {
        const workspace = { available: true, enabled: true, version: 1, history_available: true, has_eligible_hub: true,
            request_token: '00000000-0000-4000-8000-000000000003', requests: companyPage([{ ...offeredRequest, rider_eligible: true }]),
            offers_available: true, hubs: [{ id: '4', name: 'Santa Cruz Hub', tier: 'local_bayan_hub', barangays: ['Poblacion'] }], vehicles: [],
            roster: companyPage([{ id: '3', name: 'Saved Company Rider', email: 'existing@bagoo.test', hub_id: '4', hub: 'Santa Cruz Hub',
                vehicle_id: null, vehicle: 'Personal vehicle', barangay: 'Poblacion', on_duty: false, eligible: true, provenance: 'Existing assignment' }]) };
        const html = await renderPage(ui.CompanyRiderIntake, 'CompanyIntake', { workspace });
        assert.match(html, /Replace offer/);
        assert.match(html, /Withdraw offer/);
        assert.match(html, /Company riders \(1\)/);
        assert.match(html, /Saved Company Rider/);
        assert.match(html, /Existing assignment/);
        assert.match(html, /Off duty/);
        assert.match(html, /Edit assignment/);
        assert.doesNotMatch(html, /Current rider facility<|Hire rider|Approve request/);
    } finally { if (originalRoute === undefined) delete globalThis.route; else globalThis.route = originalRoute; }
});

test('the delivery map preview renders standby GPS for empty workspace and assigned stop for active work', async () => {
    const emptyHtml = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: true, queues: {} });
    assert.match(emptyHtml, /Route Map Preview \(Next Stop\)/);
    assert.match(emptyHtml, /Current rider GPS · Standby \(No active orders to deliver\)/);
    assert.doesNotMatch(emptyHtml, /Sample delivery map|Sample delivery route|Illustration only/);

    const assignedHtml = await renderPage(ui.Deliveries, 'Deliveries', { scope, isOnline: true, queues: { pickupTasks: [pickup] } });
    assert.match(assignedHtml, /Route Map Preview \(Next Stop\)/);
    assert.doesNotMatch(assignedHtml, /Sample delivery map|Illustration only/);
});
