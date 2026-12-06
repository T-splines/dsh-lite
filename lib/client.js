/*
 * dsh-lite — client half: persistent sidebar entry + session menu entries
 * inside the full page.
 *
 * Why this exists. The Lite page is served by the same host at `/lite/`, but
 * the full page has no routes and a desktop shell has no address bar — without
 * a visible entry inside the full page, users cannot discover or reach Lite
 * without manually typing `/lite`.
 *
 * This registers:
 * 1. A persistent footer action in the left sidebar (`sidebar.footer.action`),
 *    right above Settings, always visible even on an empty home screen.
 * 2. Context-menu entries on `session` (sidebar row) and `sessionHeader` ("⋯")
 *    so users can jump directly from any specific session to `/lite/?session=<id>`.
 *
 * @module dsh-lite/client
 */

window.__ModuleLoader__.load({
	id: 'dsh-lite',
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		const NS = 'dsh-lite';
		const LITE_PATH = '/lite/';
		const FULL_SESSION_STORAGE_KEY = 'dsh.sessions.current';
		const STYLE_ID = 'dsh-lite/sidebar-entry.css';

		function liteUrl(sessionId) {
			return typeof sessionId === 'string' && sessionId.length > 0
				? `${LITE_PATH}?session=${encodeURIComponent(sessionId)}`
				: LITE_PATH;
		}

		function readCurrentSessionId() {
			try {
				const raw = localStorage.getItem(FULL_SESSION_STORAGE_KEY);
				if (typeof raw !== 'string' || raw.trim().length === 0) return '';
				const trimmed = raw.trim();
				if (trimmed.startsWith('"') || trimmed.startsWith('{')) {
					const parsed = JSON.parse(trimmed);
					if (typeof parsed === 'string') return parsed;
					if (parsed && typeof parsed.sessionId === 'string') return parsed.sessionId;
					if (parsed && typeof parsed.id === 'string') return parsed.id;
					return '';
				}
				return trimmed;
			} catch {
				return '';
			}
		}

		function ensureEntryStyle() {
			if (typeof document === 'undefined') return;
			if (document.querySelector(`style[data-plugin-css=${JSON.stringify(STYLE_ID)}]`) !== null) return;
			const tag = document.createElement('style');
			tag.dataset.plugin = 'dsh-lite';
			tag.dataset.pluginCss = STYLE_ID;
			tag.textContent = [
				'.dsh-lite-sidebar-entry{display:flex;align-items:center;gap:8px;width:100%;height:36px;padding:0 12px;border:none;border-radius:var(--dsw-radius-md,8px);background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13.5px;cursor:pointer;text-align:left;transition:background .15s ease,color .15s ease;box-sizing:border-box;}',
				'.dsh-lite-sidebar-entry:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
				'.dsh-lite-sidebar-entry:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#3d5fe0);outline-offset:-2px;}',
				'.dsh-lite-sidebar-entry[data-wide="false"]{width:36px;padding:0;justify-content:center;}',
				'.dsh-lite-sidebar-entry-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary,currentColor);}',
				'.dsh-lite-sidebar-entry-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}',
				'.dsh-lite-sidebar-entry-badge{flex:none;font-size:10.5px;line-height:1;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));color:var(--dsw-alias-label-secondary,inherit);letter-spacing:.02em;}',
			].join('');
			document.head.appendChild(tag);
		}

		function tryRequire(name) {
			if (typeof require !== 'function') return null;
			try {
				return require(name);
			} catch {
				return null;
			}
		}

		function createSidebarEntry(t) {
			const jsxRuntime = tryRequire('react/jsx-runtime');
			if (!jsxRuntime || typeof jsxRuntime.jsx !== 'function' || typeof jsxRuntime.jsxs !== 'function') {
				return null;
			}
			const { jsx, jsxs } = jsxRuntime;

			function LiteIcon() {
				return jsx('svg', {
					width: 16,
					height: 16,
					viewBox: '0 0 20 20',
					fill: 'none',
					'aria-hidden': true,
					children: jsx('path', {
						d: 'M11.2 2.5 4.8 11h4.6l-.6 6.5L15.2 9h-4.6l.6-6.5Z',
						stroke: 'currentColor',
						strokeWidth: 1.6,
						strokeLinecap: 'round',
						strokeLinejoin: 'round',
					}),
				});
			}

			return function SidebarLiteEntry({ wide }) {
				const isWide = wide !== false;
				const label = t('sidebar.liteMode');
				const title = t('menu.openLite');
				const onClick = () => {
					location.assign(liteUrl(readCurrentSessionId()));
				};
				return jsxs('button', {
					type: 'button',
					className: 'dsh-lite-sidebar-entry',
					'data-wide': String(isWide),
					'data-dsh-lite-entry': 'sidebar',
					'aria-label': title,
					title,
					onClick,
					children: [
						jsx('span', { className: 'dsh-lite-sidebar-entry-icon', children: jsx(LiteIcon, {}) }),
						isWide && jsx('span', { className: 'dsh-lite-sidebar-entry-label', children: label }),
						isWide && jsx('span', { className: 'dsh-lite-sidebar-entry-badge', children: 'Lite' }),
					],
				});
			};
		}

		function apply(ctx) {
			ctx.locale.register(NS, {
				zh: {
					'menu.openLite': '打开 Lite 页面',
					'sidebar.liteMode': 'Lite 精简模式',
				},
				en: {
					'menu.openLite': 'Open in Lite',
					'sidebar.liteMode': 'Lite mode',
				},
			});
			const t = ctx.locale.bind(NS);

			// 1. Always-visible persistent entry in the left sidebar footer (above Settings).
			if (ctx.slots && typeof ctx.slots.inject === 'function' && typeof ctx.slots.register === 'function') {
				ensureEntryStyle();
				const SidebarLiteEntry = createSidebarEntry(t);
				if (SidebarLiteEntry !== null) {
					ctx.effect(
						() => ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
							{
								name: 'sidebar.footer.action',
								id: 'dsh-lite.sidebar-entry',
								order: 10,
								locale: NS,
							},
							SidebarLiteEntry,
						)),
						'dsh-lite: sidebar footer entry',
					);
				}
			}

			// 2. Session context menus: `session` (sidebar row) and `sessionHeader` ("⋯").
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

		const inject = ['contextMenus', 'locale', 'slots'];

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	},
});
