/** Panel de administración. Cada acción se vuelve a autorizar y se audita en el servidor. */
import { ROLES } from '@manitype/core';
import { hasRole } from '../../app/permissions';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { confirmDialog, field, loadInto, openModal, pageHeader, statTile, toast, toastError, toggle } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { date, num } from '../../lib/format';
import { t, tDynamic, type MessageKey } from '../../lib/i18n';
import { adminApi } from '../../services/api';
import { RESOURCE_SPECS, type FieldSpec, type ResourceSpec } from './resourceSpecs';

type Tab = 'overview' | 'users' | 'content' | 'reports' | 'certificates' | 'audit' | 'settings';
const TAB_ROLES: Record<Tab, 'editor' | 'admin' | 'superadmin'> = {
  overview: 'editor', content: 'editor', users: 'admin', reports: 'admin', certificates: 'admin', audit: 'admin', settings: 'superadmin',
};

function cell(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? '✓' : '✗';
  if (typeof value === 'object') return JSON.stringify(value).slice(0, 60);
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return date(text);
  return text.length > 70 ? `${text.slice(0, 70)}…` : text;
}

function table(headers: string[], rows: HTMLElement[]): HTMLElement {
  return h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, headers.map((x) => h('th', null, x)))), h('tbody', null, rows)));
}

// ---------------------------------------------------------------- Resumen
function overviewTab(): HTMLElement {
  const box = h('div');
  void loadInto(box, () => adminApi.overview(), ({ overview }) => h('div', { class: 'stat-grid' }, Object.entries(overview).map(([key, value]) => statTile(tDynamic(`admin.overview.${key}`), num(value)))));
  return box;
}

// ---------------------------------------------------------------- Usuarios
function usersTab(): HTMLElement {
  const actor = getState().user!;
  const search = h('input', { class: 'input', placeholder: t('common.search'), attrs: { 'aria-label': t('common.search') } });
  const box = h('div');
  const load = () =>
    loadInto(box, () => adminApi.users(search.value.trim()), ({ items, total }) => [
      h('p', { class: 'faint' }, `${total} ${t('common.user').toLowerCase()}`),
      table(
        [t('common.user'), 'Email', t('admin.role'), t('common.status'), t('common.level'), t('common.date'), t('admin.lastLogin'), t('common.actions')],
        items.map((u) => {
          const roleSelect = h('select', { class: 'input input-compact', disabled: actor.role !== 'superadmin' || u.id === actor.id, attrs: { 'aria-label': t('admin.role') } }, ROLES.map((r) => h('option', { value: r, selected: r === u.role }, tDynamic(`admin.roles.${r}`))));
          roleSelect.addEventListener('change', async () => {
            try {
              await adminApi.updateUser(u.id, { role: roleSelect.value });
              toast(t('admin.saved'), 'success');
            } catch (error) {
              toastError(error);
              void load();
            }
          });
          const suspended = u.status === 'suspended';
          return h(
            'tr',
            null,
            h('td', null, h('a', { href: `/u/${u.username}` }, u.username)),
            h('td', { class: 'faint' }, u.email),
            h('td', null, roleSelect),
            h('td', null, h('span', { class: `badge ${suspended ? 'badge-danger' : 'badge-success'}` }, tDynamic(`admin.statuses.${u.status}`))),
            h('td', { class: 'num' }, num(u.xp)),
            h('td', null, date(u.created_at)),
            h('td', null, date(u.last_login_at)),
            h('td', null, u.id === actor.id ? '—' : h('button', {
              class: `btn btn-sm ${suspended ? 'btn-soft' : 'btn-danger'}`,
              onClick: async () => {
                try {
                  await adminApi.updateUser(u.id, { status: suspended ? 'active' : 'suspended' });
                  toast(t('admin.saved'), 'success');
                  void load();
                } catch (error) {
                  toastError(error);
                }
              },
            }, suspended ? t('admin.activate') : t('admin.suspend'))),
          );
        }),
      ),
    ]);
  search.addEventListener('keydown', (e) => e.key === 'Enter' && void load());
  void load();
  return h('div', null, h('div', { class: 'row' }, search, h('button', { class: 'btn btn-ghost', onClick: () => void load() }, icon('search', 16), t('admin.filter'))), box);
}

// ---------------------------------------------------------------- Contenido (CRUD genérico)
function fieldInput(spec: FieldSpec, value: unknown): { el: HTMLElement; read: () => unknown } {
  switch (spec.type) {
    case 'boolean': {
      let current = Boolean(value);
      return { el: toggle(spec.key, current, (v) => (current = v)), read: () => current };
    }
    case 'number': {
      const input = h('input', { type: 'number', value: value === undefined || value === null ? '' : String(value) });
      return { el: field(spec.key, input), read: () => (input.value === '' ? undefined : Number(input.value)) };
    }
    case 'select': {
      const options = [...(spec.nullable ? [''] : []), ...(spec.options ?? [])];
      const sel = h('select', null, options.map((o) => h('option', { value: o, selected: o === (value ?? '') }, o || '—')));
      return { el: field(spec.key, sel), read: () => (sel.value === '' && spec.nullable ? null : sel.value) };
    }
    case 'textarea': {
      const area = h('textarea');
      area.value = value === undefined || value === null ? '' : String(value);
      return { el: field(spec.key, area), read: () => area.value };
    }
    case 'json':
    case 'i18n': {
      const area = h('textarea', { class: 'mono' });
      area.value = value === undefined ? (spec.type === 'i18n' ? '{\n  "es": "",\n  "en": ""\n}' : '{}') : JSON.stringify(value, null, 2);
      return {
        el: field(spec.key, area, t('admin.jsonHint')),
        read: () => {
          try {
            return JSON.parse(area.value);
          } catch {
            area.setAttribute('aria-invalid', 'true');
            throw new Error('json');
          }
        },
      };
    }
    case 'datetime': {
      const input = h('input', { type: 'datetime-local', value: typeof value === 'string' ? value.slice(0, 16) : '' });
      return { el: field(spec.key, input), read: () => (input.value ? new Date(input.value).toISOString() : undefined) };
    }
    default: {
      const input = h('input', { value: value === undefined || value === null ? '' : String(value) });
      return { el: field(spec.key, input), read: () => (input.value === '' && spec.nullable ? null : input.value) };
    }
  }
}

function openEditor(resource: string, spec: ResourceSpec, item: Record<string, unknown> | null, onSaved: () => void): void {
  const inputs = spec.fields.map((f) => ({ spec: f, ...fieldInput(f, item?.[f.key]) }));
  const saveButton = h('button', {
    class: 'btn',
    onClick: async () => {
      const body: Record<string, unknown> = {};
      try {
        for (const input of inputs) {
          const value = input.read();
          if (value !== undefined) body[input.spec.key] = value;
        }
      } catch {
        return toast(t('errors.validation_error'), 'error');
      }
      try {
        if (item) await adminApi.update(resource, String(item[spec.idKey]), body);
        else await adminApi.create(resource, body);
        modal.close();
        toast(t('admin.saved'), 'success');
        onSaved();
      } catch (error) {
        toastError(error);
      }
    },
  }, t('common.save'));
  const modal = openModal({ title: item ? t('admin.editItem') : t('admin.newItem'), wide: true, body: h('div', { class: 'stack' }, inputs.map((i) => i.el)), actions: [saveButton] });
}

function contentTab(): HTMLElement {
  const role = getState().user!.role;
  const available = Object.entries(RESOURCE_SPECS).filter(([, spec]) => hasRole(role, spec.minRole));
  let resource = available[0]?.[0] ?? 'texts';
  let offset = 0;
  const filters: Record<string, string> = {};
  const toolbar = h('div', { class: 'row admin-toolbar' });
  const box = h('div');
  const search = h('input', { class: 'input', placeholder: t('common.search'), attrs: { 'aria-label': t('common.search') } });

  const load = () => {
    const spec = RESOURCE_SPECS[resource]!;
    return loadInto(box, () => adminApi.list(resource, { q: search.value.trim(), offset, limit: 25, ...filters }), ({ items, total }) => [
      table(
        [...spec.columns, t('common.actions')],
        items.map((item) =>
          h(
            'tr',
            null,
            spec.columns.map((c) => h('td', null, cell(item[c]))),
            h(
              'td',
              { class: 'row' },
              h('button', { class: 'icon-btn', attrs: { 'aria-label': t('common.edit') }, onClick: () => openEditor(resource, spec, item, () => void load()) }, icon('edit', 16)),
              spec.allowDelete
                ? h('button', {
                    class: 'icon-btn',
                    attrs: { 'aria-label': t('common.delete') },
                    onClick: async () => {
                      if (!(await confirmDialog(t('admin.confirmDelete'), t('common.delete')))) return;
                      try {
                        await adminApi.remove(resource, String(item[spec.idKey]));
                        void load();
                      } catch (error) {
                        toastError(error);
                      }
                    },
                  }, icon('trash', 16))
                : null,
            ),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row-between pager' },
        h('span', { class: 'faint' }, `${offset + 1}–${Math.min(offset + 25, total)} ${t('common.of')} ${total}`),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', disabled: offset === 0, onClick: () => ((offset = Math.max(0, offset - 25)), void load()) }, t('common.previous')), h('button', { class: 'btn btn-ghost btn-sm', disabled: offset + 25 >= total, onClick: () => ((offset += 25), void load()) }, t('common.nextPage'))),
      ),
    ]);
  };

  const renderToolbar = () => {
    const spec = RESOURCE_SPECS[resource]!;
    const resourceSelect = h('select', { class: 'input input-compact', attrs: { 'aria-label': t('admin.tabs.content') }, onChange: (e: Event) => {
      resource = (e.target as HTMLSelectElement).value;
      offset = 0;
      for (const key of Object.keys(filters)) delete filters[key];
      renderToolbar();
      void load();
    } }, available.map(([key]) => h('option', { value: key, selected: key === resource }, tDynamic(`admin.resources.${key}`))));
    replace(
      toolbar,
      resourceSelect,
      search,
      (spec.filters ?? []).map((f) => {
        const sel = h('select', { class: 'input input-compact', attrs: { 'aria-label': f.key }, onChange: () => ((filters[f.key] = sel.value), (offset = 0), void load()) }, h('option', { value: '' }, `${f.key}: ${t('common.all')}`), f.options.map((o) => h('option', { value: o }, o)));
        return sel;
      }),
      h('button', { class: 'btn btn-ghost btn-sm', onClick: () => ((offset = 0), void load()) }, icon('search', 14), t('admin.filter')),
      spec.allowCreate ? h('button', { class: 'btn btn-sm', onClick: () => openEditor(resource, spec, null, () => void load()) }, icon('plus', 14), t('admin.newItem')) : null,
    );
  };
  search.addEventListener('keydown', (e) => e.key === 'Enter' && ((offset = 0), void load()));
  renderToolbar();
  void load();
  return h('div', null, toolbar, box);
}

// ---------------------------------------------------------------- Reportes
function reportsTab(): HTMLElement {
  const flagged = h('div');
  const security = h('div');
  const loadFlagged = () =>
    loadInto(flagged, () => adminApi.flagged(), ({ items }) =>
      items.length
        ? table(
            [t('common.user'), t('common.mode'), t('common.wpm'), t('common.accuracy'), t('admin.flags'), t('common.date'), t('common.actions')],
            items.map((r) =>
              h(
                'tr',
                null,
                h('td', null, String(r.username)),
                h('td', null, `${r.language} · ${r.mode} · ${r.duration_seconds ?? '—'}s`),
                h('td', { class: 'num' }, num(Number(r.wpm), 1)),
                h('td', { class: 'num' }, num(Number(r.accuracy), 1)),
                h('td', null, (r.flags as string[]).join(', ')),
                h('td', null, date(String(r.created_at))),
                h(
                  'td',
                  { class: 'row' },
                  (['approve', 'reject'] as const).map((decision) =>
                    h('button', {
                      class: `btn btn-sm ${decision === 'approve' ? 'btn-soft' : 'btn-danger'}`,
                      onClick: async () => {
                        try {
                          await adminApi.review(String(r.id), decision);
                          void loadFlagged();
                        } catch (error) {
                          toastError(error);
                        }
                      },
                    }, t(`admin.${decision}`)),
                  ),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, t('common.empty')),
    );
  void loadFlagged();
  void loadInto(security, () => adminApi.security(), ({ items }) =>
    table([t('common.date'), t('admin.action'), t('common.status'), t('common.user'), t('admin.details')], items.map((e) => h('tr', null, h('td', null, date(String(e.created_at))), h('td', null, String(e.event_type)), h('td', null, h('span', { class: `badge ${e.severity === 'warning' ? 'badge-warning' : e.severity === 'critical' ? 'badge-danger' : ''}` }, String(e.severity))), h('td', null, cell(e.username)), h('td', { class: 'faint' }, cell(e.details))))),
  );
  return h('div', { class: 'stack' }, h('div', { class: 'card' }, h('h2', null, t('admin.flagged')), flagged), h('div', { class: 'card' }, h('h2', null, t('admin.security')), security));
}

// ---------------------------------------------------------------- Certificados
function certificatesTab(): HTMLElement {
  const search = h('input', { class: 'input', placeholder: 'MT-XXXX / user', attrs: { 'aria-label': t('common.search') } });
  const box = h('div');
  const load = () =>
    loadInto(box, () => adminApi.certificates(search.value.trim()), ({ items }) =>
      table(
        [t('certs.verifyCode'), t('common.user'), t('common.wpm'), t('certs.category'), t('common.date'), t('common.status'), t('common.actions')],
        items.map((c) =>
          h(
            'tr',
            null,
            h('td', { class: 'mono' }, h('a', { href: `/verify/${c.code}` }, String(c.code))),
            h('td', null, String(c.username)),
            h('td', { class: 'num' }, num(Number(c.wpm), 1)),
            h('td', null, tDynamic(`certs.categories.${c.category}`)),
            h('td', null, date(String(c.issued_at))),
            h('td', null, c.revoked_at ? h('span', { class: 'badge badge-danger' }, t('certs.revoked')) : h('span', { class: 'badge badge-success' }, t('certs.valid'))),
            h('td', null, c.revoked_at ? '—' : h('button', {
              class: 'btn btn-sm btn-danger',
              onClick: () => {
                const reason = h('input', { maxLength: 200 });
                const confirm = h('button', {
                  class: 'btn btn-danger',
                  onClick: async () => {
                    try {
                      await adminApi.revokeCertificate(String(c.id), reason.value.trim());
                      modal.close();
                      void load();
                    } catch (error) {
                      toastError(error);
                    }
                  },
                }, t('admin.revoke'));
                const modal = openModal({ title: t('admin.revoke'), body: field(t('admin.revokeReason'), reason), actions: [confirm] });
              },
            }, t('admin.revoke'))),
          ),
        ),
      ),
    );
  search.addEventListener('keydown', (e) => e.key === 'Enter' && void load());
  void load();
  return h('div', null, h('div', { class: 'row' }, search, h('button', { class: 'btn btn-ghost', onClick: () => void load() }, t('admin.filter'))), box);
}

// ---------------------------------------------------------------- Auditoría
function auditTab(): HTMLElement {
  const box = h('div');
  void loadInto(box, () => adminApi.audit(), ({ items }) =>
    table([t('common.date'), t('admin.actor'), t('admin.action'), t('admin.entity'), t('admin.details')], items.map((a) => h('tr', null, h('td', null, date(String(a.created_at))), h('td', null, cell(a.actor)), h('td', null, String(a.action)), h('td', null, `${a.entity_type}${a.entity_id ? ` #${a.entity_id}` : ''}`), h('td', { class: 'faint' }, cell(a.details))))),
  );
  return box;
}

// ---------------------------------------------------------------- Configuración general
function settingsTab(): HTMLElement {
  const box = h('div', { class: 'card' });
  void loadInto(box, () => adminApi.settings(), ({ settings }) => {
    const values = { ...settings };
    const announcement = h('input', { value: String(values.announcement ?? ''), maxLength: 280 });
    return h(
      'div',
      { class: 'stack' },
      toggle(t('admin.settingsKeys.registration_open'), Boolean(values.registration_open), (v) => (values.registration_open = v)),
      toggle(t('admin.settingsKeys.races_enabled'), Boolean(values.races_enabled), (v) => (values.races_enabled = v)),
      field(t('admin.settingsKeys.announcement'), announcement),
      h('button', {
        class: 'btn',
        onClick: async () => {
          try {
            await adminApi.updateSettings({ registration_open: values.registration_open, races_enabled: values.races_enabled, announcement: announcement.value.trim() });
            toast(t('admin.saved'), 'success');
          } catch (error) {
            toastError(error);
          }
        },
      }, t('common.save')),
    );
  });
  return box;
}

const RENDERERS: Record<Tab, () => HTMLElement> = {
  overview: overviewTab, users: usersTab, content: contentTab, reports: reportsTab, certificates: certificatesTab, audit: auditTab, settings: settingsTab,
};

const AdminPage: PageFactory = () => {
  const role = getState().user!.role;
  const tabs = (Object.keys(TAB_ROLES) as Tab[]).filter((tab) => hasRole(role, TAB_ROLES[tab]));
  let active: Tab = tabs[0] ?? 'overview';
  const tabBar = h('div', { class: 'tabs', role: 'tablist' });
  const panel = h('div', { role: 'tabpanel' });
  const render = () => {
    replace(tabBar, tabs.map((tab) => h('button', { class: 'tab', role: 'tab', attrs: { 'aria-selected': String(tab === active) }, onClick: () => ((active = tab), render()) }, t(`admin.tabs.${tab}` as MessageKey))));
    replace(panel, RENDERERS[active]());
  };
  render();
  return { el: h('section', { class: 'container admin-page' }, pageHeader(t('admin.title'), `${t('admin.role')}: ${tDynamic(`admin.roles.${role}`)}`), tabBar, panel) };
};

export default AdminPage;
