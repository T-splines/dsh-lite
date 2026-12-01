/*
 * dsh-lite — client half: a "Lite" entry in the full page's session menus.
 *
 * Why this exists. The Lite page is served by the same host at `/lite/`, but
 * the full page has no routes and a desktop shell has no address bar — without
 * an entry inside the full page, a desktop user has no way to reach Lite at
 * all. This registers one menu item ("打开 Lite 页面") on both session-menu
 * targets exactly the way the host's own "Open In…" entry does
 * (dsh-client-ui-open-in-app), and carries the session over through
 * `/lite/?session=<id>`, which Lite already understands. The reverse direction
 * (Lite → full page) is a button inside Lite itself.
 *
 * Shape constraints (browser bundles are opaque artifacts, no build step): this
 * file is plain browser JS that registers with the page's module loader and
 * reads nothing beyond `contextMenus` and `locale`. Every service read must be
 * listed in `exports.inject`, otherwise the loader fails the whole entry with
 * "cannot get property … without inject".
 *
 * @module dsh-lite/client
 */

window.__ModuleLoader__.load({
	id: 'dsh-lite',
	factory: () => {
		var module = { exports: {} };
		var exports = module.exports;

		const NS = 'dsh-lite';
		const LITE_PATH = '/lite/';

		function liteUrl(sessionId) {
			return typeof sessionId === 'string' && sessionId.length > 0
				? `${LITE_PATH}?session=${encodeURIComponent(sessionId)}`
				: LITE_PATH;
		}

		function apply(ctx) {
			ctx.locale.register(NS, {
				zh: { 'menu.openLite': '打开 Lite 页面' },
				en: { 'menu.openLite': 'Open in Lite' },
			});
			const t = ctx.locale.bind(NS);
			// `session` is the sidebar row menu, `sessionHeader` the header "⋯"
			// menu; the host resolves both with `{ sessionId }`. Same two targets
			// and the same separator convention as the host's "Open In…" entry.
			for (const target of ['session', 'sessionHeader']) {
				ctx.effect(() => ctx.contextMenus.register({
					id: 'dsh-lite.open',
					target,
					order: 900,
					observe: () => [ctx.locale],
					resolve: ({ sessionId }) => [{
						id: 'openLite',
						label: t('menu.openLite'),
						separatorBefore: target === 'sessionHeader',
						run: async () => { location.assign(liteUrl(sessionId)); },
					}],
				}), `dsh-lite: ${target} menu`);
			}
		}

		const inject = ['contextMenus', 'locale'];

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
