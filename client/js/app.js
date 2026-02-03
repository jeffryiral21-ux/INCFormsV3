const apiBase = '/api';

const state = {
  user: null,
  menus: [],
  tables: [],
  types: [],
  token: localStorage.getItem('token') || null
};

const app = document.getElementById('app');
const nav = document.getElementById('main-nav');
const userLabel = document.getElementById('user-label');
const logoutBtn = document.getElementById('logout-btn');

logoutBtn?.addEventListener('click', () => {
  localStorage.removeItem('token');
  state.token = null;
  state.user = null;
  navigate('/login');
});

function navigate(path) {
  window.history.pushState({}, '', path);
  renderRoute();
}

window.addEventListener('popstate', renderRoute);

async function apiFetch(path, options = {}) {
  const headers = options.headers || {};
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...headers
    }
  });
  if (response.status === 401) {
    navigate('/login');
    return null;
  }
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

function setNavMenus() {
  nav.innerHTML = '';
  const homeItem = document.createElement('div');
  homeItem.className = 'nav-item';
  homeItem.textContent = 'Home';
  homeItem.addEventListener('click', () => navigate('/'));
  nav.appendChild(homeItem);

  const adminItem = document.createElement('div');
  adminItem.className = 'nav-item';
  adminItem.textContent = 'Admin';
  adminItem.addEventListener('click', () => navigate('/admin'));
  nav.appendChild(adminItem);

  const templateItem = document.createElement('div');
  templateItem.className = 'nav-item';
  templateItem.textContent = 'Templates';
  templateItem.addEventListener('click', () => navigate('/templates'));
  nav.appendChild(templateItem);

  const menuMap = new Map();
  state.menus.forEach((menu) => menuMap.set(menu.id, { ...menu, children: [] }));
  menuMap.forEach((menu) => {
    if (menu.parentId && menuMap.has(menu.parentId)) {
      menuMap.get(menu.parentId).children.push(menu);
    }
  });
  const rootMenus = Array.from(menuMap.values()).filter((menu) => !menu.parentId).sort((a, b) => a.order - b.order);
  rootMenus.forEach((menu) => {
    const navItem = document.createElement('div');
    navItem.className = 'nav-item';
    navItem.textContent = menu.label;
    const submenu = document.createElement('div');
    submenu.className = 'submenu';
    menu.children.sort((a, b) => a.order - b.order).forEach((child) => {
      const link = document.createElement('a');
      link.textContent = child.label;
      link.href = child.route;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        navigate(child.route);
      });
      submenu.appendChild(link);
    });
    if (menu.tableId) {
      navItem.addEventListener('click', () => navigate(menu.route));
    }
    navItem.appendChild(submenu);
    nav.appendChild(navItem);
  });
}

function renderLogin() {
  nav.innerHTML = '';
  userLabel.textContent = '';
  logoutBtn.classList.add('hidden');
  app.innerHTML = `
    <div class="card" style="max-width:420px;margin:40px auto;">
      <h2>Login</h2>
      <form id="login-form">
        <label>Email</label>
        <input type="email" name="email" required />
        <label>Password</label>
        <input type="password" name="password" required />
        <button type="submit">Login</button>
      </form>
    </div>
  `;
  document.getElementById('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const payload = {
      email: form.email.value,
      password: form.password.value
    };
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (data?.token) {
      state.token = data.token;
      localStorage.setItem('token', data.token);
      await hydrate();
      navigate('/');
    } else {
      alert('Login failed');
    }
  });
}

function renderHome() {
  const writeAccess = canWrite();
  app.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Report Builder</h2>
        ${writeAccess ? `
        <form id="report-form">
          <label>Table</label>
          <select name="table" required>
            <option value="">Select table</option>
            ${state.tables.map((table) => `<option value="${table.id}">${table.label}</option>`).join('')}
          </select>
          <label>Columns (comma separated field names)</label>
          <input type="text" name="columns" placeholder="name,status" />
          <label>Filter (field=value)</label>
          <input type="text" name="filter" placeholder="status=Open" />
          <label>Aggregates (count|sum|avg:field)</label>
          <input type="text" name="aggregates" placeholder="count:id,sum:amount" />
          <label>Report name</label>
          <input type="text" name="name" required />
          <button type="submit">Save Report</button>
        </form>
        ` : '<p>View-only users can run reports but cannot create them.</p>'}
      </div>
      <div class="card">
        <h2>Saved Reports</h2>
        <div id="reports-list"></div>
      </div>
    </div>
  `;

  if (writeAccess) {
    document.getElementById('report-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const filters = form.filter.value
        ? [{ field: form.filter.value.split('=')[0], value: form.filter.value.split('=')[1] }]
        : [];
      const columns = form.columns.value ? form.columns.value.split(',').map((item) => item.trim()) : [];
      const aggregates = form.aggregates.value
        ? form.aggregates.value.split(',').map((item) => {
            const [type, field] = item.split(':');
            return { type, field };
          })
        : [];
      const payload = {
        name: form.name.value,
        tableId: form.table.value,
        definitionJson: { columns, filters, aggregates },
        permissionsJson: { roles: ['ADMIN', 'WRITE', 'VIEW_ONLY'] }
      };
      await apiFetch('/reports', { method: 'POST', body: JSON.stringify(payload) });
      renderReports();
    });
  }

  renderReports();
}

async function renderReports() {
  const reports = await apiFetch('/reports');
  const container = document.getElementById('reports-list');
  if (!reports) return;
  container.innerHTML = reports.map((report) => `
    <div class="card">
      <strong>${report.name}</strong>
      <div class="toolbar">
        <button data-run="${report.id}">Run</button>
      </div>
      <div id="report-${report.id}"></div>
    </div>
  `).join('');
  container.querySelectorAll('button[data-run]').forEach((button) => {
    button.addEventListener('click', async () => {
      const reportId = button.getAttribute('data-run');
      const result = await apiFetch(`/reports/${reportId}/run`, { method: 'POST' });
      const output = document.getElementById(`report-${reportId}`);
      if (!result) return;
      output.innerHTML = `
        <pre>${JSON.stringify(result, null, 2)}</pre>
      `;
    });
  });
}

function canWrite() {
  return state.user?.roles?.includes('ADMIN') || state.user?.roles?.includes('WRITE');
}

function renderAdmin() {
  const canAdmin = state.user?.roles?.includes('ADMIN');
  if (!canAdmin) {
    app.innerHTML = `<div class="card"><h2>Access denied</h2></div>`;
    return;
  }
  app.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Tables</h2>
        <form id="table-form">
          <input name="name" placeholder="table_name" required />
          <input name="label" placeholder="Label" required />
          <textarea name="description" placeholder="Description"></textarea>
          <button type="submit">Create Table</button>
        </form>
        <div id="table-list"></div>
      </div>
      <div class="card">
        <h2>Fields</h2>
        <form id="field-form">
          <select name="tableId" required>
            <option value="">Select table</option>
            ${state.tables.map((table) => `<option value="${table.id}">${table.label}</option>`).join('')}
          </select>
          <input name="name" placeholder="field_name" required />
          <input name="label" placeholder="Label" required />
          <select name="typeId" required>
            ${state.types.map((type) => `<option value="${type.id}">${type.name}</option>`).join('')}
          </select>
          <label><input type="checkbox" name="isRequired" /> Required</label>
          <label><input type="checkbox" name="isUnique" /> Unique</label>
          <input name="order" type="number" placeholder="Order" value="0" />
          <button type="submit">Create Field</button>
        </form>
        <div id="field-list"></div>
      </div>
      <div class="card">
        <h2>Types</h2>
        <form id="type-form">
          <input name="name" placeholder="Custom type name" required />
          <select name="baseType" required>
            <option value="string">string</option>
            <option value="text">text</option>
            <option value="integer">integer</option>
            <option value="decimal">decimal</option>
            <option value="boolean">boolean</option>
            <option value="date">date</option>
            <option value="datetime">datetime</option>
          </select>
          <textarea name="configJson" placeholder='{"enum":["A","B"],"regex":"^..$"}'></textarea>
          <button type="submit">Create Type</button>
        </form>
        <div id="type-list"></div>
      </div>
      <div class="card">
        <h2>Relations</h2>
        <form id="relation-form">
          <select name="fromTableId" required>
            ${state.tables.map((table) => `<option value="${table.id}">${table.label}</option>`).join('')}
          </select>
          <select name="toTableId" required>
            ${state.tables.map((table) => `<option value="${table.id}">${table.label}</option>`).join('')}
          </select>
          <select name="relationKind">
            <option value="one_to_one">1:1</option>
            <option value="one_to_many">1:N</option>
            <option value="many_to_many">N:M</option>
          </select>
          <select name="cascadeRule">
            <option value="restrict">Restrict</option>
            <option value="cascade">Cascade</option>
            <option value="set_null">Set null</option>
          </select>
          <button type="submit">Create Relation</button>
        </form>
        <div id="relation-list"></div>
      </div>
      <div class="card">
        <h2>Menus</h2>
        <form id="menu-form">
          <input name="label" placeholder="Label" required />
          <input name="route" placeholder="/t/..." required />
          <select name="tableId">
            <option value="">No table</option>
            ${state.tables.map((table) => `<option value="${table.id}">${table.label}</option>`).join('')}
          </select>
          <input name="order" type="number" placeholder="Order" value="0" />
          <button type="submit">Create Menu</button>
        </form>
        <div id="menu-list"></div>
      </div>
      <div class="card">
        <h2>Users</h2>
        <form id="user-form">
          <input name="email" placeholder="Email" required />
          <input name="displayName" placeholder="Display name" required />
          <input name="password" placeholder="Password" type="password" required />
          <select name="roles" multiple>
            <option value="VIEW_ONLY">VIEW_ONLY</option>
            <option value="WRITE">WRITE</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <button type="submit">Create User</button>
        </form>
        <div id="user-list"></div>
      </div>
    </div>
  `;

  document.getElementById('table-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    await apiFetch('/meta/tables', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name.value,
        label: form.label.value,
        description: form.description.value
      })
    });
    await hydrate();
    renderAdmin();
  });

  document.getElementById('field-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    await apiFetch('/meta/fields', {
      method: 'POST',
      body: JSON.stringify({
        tableId: form.tableId.value,
        name: form.name.value,
        label: form.label.value,
        typeId: form.typeId.value,
        isRequired: form.isRequired.checked,
        isUnique: form.isUnique.checked,
        order: Number(form.order.value)
      })
    });
    await hydrate();
    renderAdmin();
  });

  document.getElementById('type-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    let configJson = {};
    if (form.configJson.value) {
      try {
        configJson = JSON.parse(form.configJson.value);
      } catch (error) {
        alert('Invalid JSON for type config');
        return;
      }
    }
    await apiFetch('/meta/types', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name.value,
        baseType: form.baseType.value,
        configJson
      })
    });
    await hydrate();
    renderAdmin();
  });

  document.getElementById('relation-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    await apiFetch('/meta/relations', {
      method: 'POST',
      body: JSON.stringify({
        fromTableId: form.fromTableId.value,
        toTableId: form.toTableId.value,
        relationKind: form.relationKind.value,
        cascadeRule: form.cascadeRule.value
      })
    });
    renderAdmin();
  });

  document.getElementById('menu-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    await apiFetch('/meta/menus', {
      method: 'POST',
      body: JSON.stringify({
        label: form.label.value,
        route: form.route.value,
        tableId: form.tableId.value || null,
        order: Number(form.order.value)
      })
    });
    await hydrate();
    renderAdmin();
  });

  document.getElementById('user-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const roles = Array.from(form.roles.selectedOptions).map((opt) => opt.value);
    await apiFetch('/users', {
      method: 'POST',
      body: JSON.stringify({
        email: form.email.value,
        displayName: form.displayName.value,
        password: form.password.value,
        roles
      })
    });
    renderAdmin();
  });

  renderAdminLists();
}

async function renderAdminLists() {
  const [tables, types, relations, menus, users] = await Promise.all([
    apiFetch('/meta/tables'),
    apiFetch('/meta/types'),
    apiFetch('/meta/relations'),
    apiFetch('/meta/menus'),
    apiFetch('/users')
  ]);

  document.getElementById('table-list').innerHTML = tables.map((table) => `
    <div>
      <strong>${table.label}</strong> (${table.name})
      <button data-table-edit="${table.id}">Edit</button>
      <button data-delete="${table.id}">Delete</button>
    </div>
  `).join('');
  document.querySelectorAll('[data-table-edit]').forEach((button) => {
    button.addEventListener('click', async () => {
      const label = prompt('New label');
      if (!label) return;
      await apiFetch(`/meta/tables/${button.getAttribute('data-table-edit')}`, {
        method: 'PUT',
        body: JSON.stringify({ label })
      });
      await hydrate();
      renderAdmin();
    });
  });
  document.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await apiFetch(`/meta/tables/${button.getAttribute('data-delete')}`, { method: 'DELETE' });
      await hydrate();
      renderAdmin();
    });
  });

  document.getElementById('type-list').innerHTML = types.map((type) => `
    <div>
      <strong>${type.name}</strong> (${type.baseType})
      <button data-type-edit="${type.id}">Edit</button>
      <button data-type-delete="${type.id}">Delete</button>
    </div>
  `).join('');
  document.querySelectorAll('[data-type-edit]').forEach((button) => {
    button.addEventListener('click', async () => {
      const name = prompt('New name');
      if (!name) return;
      await apiFetch(`/meta/types/${button.getAttribute('data-type-edit')}`, {
        method: 'PUT',
        body: JSON.stringify({ name })
      });
      await hydrate();
      renderAdmin();
    });
  });
  document.querySelectorAll('[data-type-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await apiFetch(`/meta/types/${button.getAttribute('data-type-delete')}`, { method: 'DELETE' });
      await hydrate();
      renderAdmin();
    });
  });

  document.getElementById('relation-list').innerHTML = relations.map((rel) => `
    <div>
      <strong>${rel.relationKind}</strong> (${rel.fromTableId} -> ${rel.toTableId})
      <button data-relation-edit="${rel.id}">Edit</button>
      <button data-relation-delete="${rel.id}">Delete</button>
    </div>
  `).join('');
  document.querySelectorAll('[data-relation-edit]').forEach((button) => {
    button.addEventListener('click', async () => {
      const relationKind = prompt('Relation kind (one_to_one/one_to_many/many_to_many)');
      if (!relationKind) return;
      await apiFetch(`/meta/relations/${button.getAttribute('data-relation-edit')}`, {
        method: 'PUT',
        body: JSON.stringify({ relationKind })
      });
      renderAdmin();
    });
  });
  document.querySelectorAll('[data-relation-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await apiFetch(`/meta/relations/${button.getAttribute('data-relation-delete')}`, { method: 'DELETE' });
      renderAdmin();
    });
  });

  document.getElementById('menu-list').innerHTML = menus.map((menu) => `
    <div>
      <strong>${menu.label}</strong> (${menu.route})
      <button data-menu-edit="${menu.id}">Edit</button>
      <button data-menu-delete="${menu.id}">Delete</button>
    </div>
  `).join('');
  document.querySelectorAll('[data-menu-edit]').forEach((button) => {
    button.addEventListener('click', async () => {
      const label = prompt('New label');
      if (!label) return;
      await apiFetch(`/meta/menus/${button.getAttribute('data-menu-edit')}`, {
        method: 'PUT',
        body: JSON.stringify({ label })
      });
      await hydrate();
      renderAdmin();
    });
  });
  document.querySelectorAll('[data-menu-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await apiFetch(`/meta/menus/${button.getAttribute('data-menu-delete')}`, { method: 'DELETE' });
      await hydrate();
      renderAdmin();
    });
  });

  document.getElementById('user-list').innerHTML = users.map((user) => `
    <div>
      <strong>${user.displayName}</strong> (${user.email}) - ${user.roles.join(', ')}
      <button data-user-edit="${user.id}">Edit</button>
      <button data-user-delete="${user.id}">Delete</button>
    </div>
  `).join('');
  document.querySelectorAll('[data-user-edit]').forEach((button) => {
    button.addEventListener('click', async () => {
      const displayName = prompt('Display name');
      if (!displayName) return;
      await apiFetch(`/users/${button.getAttribute('data-user-edit')}`, {
        method: 'PUT',
        body: JSON.stringify({ displayName })
      });
      renderAdmin();
    });
  });
  document.querySelectorAll('[data-user-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await apiFetch(`/users/${button.getAttribute('data-user-delete')}`, { method: 'DELETE' });
      renderAdmin();
    });
  });

  const fieldsContainer = document.getElementById('field-list');
  if (fieldsContainer) {
    fieldsContainer.innerHTML = state.tables.map((table) => `
      <div>
        <strong>${table.label}</strong>
        <ul>
          ${(table.fields || []).map((field) => `
            <li>${field.label} (${field.name})
              <button data-field-edit="${field.id}">Edit</button>
              <button data-field-delete="${field.id}">Delete</button>
            </li>
          `).join('')}
        </ul>
      </div>
    `).join('');
    fieldsContainer.querySelectorAll('[data-field-edit]').forEach((button) => {
      button.addEventListener('click', async () => {
        const label = prompt('New label');
        if (!label) return;
        await apiFetch(`/meta/fields/${button.getAttribute('data-field-edit')}`, {
          method: 'PUT',
          body: JSON.stringify({ label })
        });
        await hydrate();
        renderAdmin();
      });
    });
    fieldsContainer.querySelectorAll('[data-field-delete]').forEach((button) => {
      button.addEventListener('click', async () => {
        await apiFetch(`/meta/fields/${button.getAttribute('data-field-delete')}`, { method: 'DELETE' });
        await hydrate();
        renderAdmin();
      });
    });
  }
}

async function renderTableList(tableId) {
  const table = state.tables.find((item) => item.id === tableId);
  if (!table) {
    app.innerHTML = `<div class="card"><h2>Table not found</h2></div>`;
    return;
  }
  const records = await apiFetch(`/records/${tableId}`);
  renderTableListWithData(tableId, records);
}

function renderTableListWithData(tableId, records) {
  const table = state.tables.find((item) => item.id === tableId);
  const writeAccess = canWrite();
  app.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <h2>${table.label} Records</h2>
        ${writeAccess ? '<button id="new-record">New</button>' : ''}
      </div>
      <form id="list-filters" class="toolbar">
        <input name="search" placeholder="Search" />
        <select name="sortField">
          <option value="">Sort field</option>
          ${table.fields.map((field) => `<option value="${field.name}">${field.label}</option>`).join('')}
        </select>
        <select name="sortDir">
          <option value="asc">Asc</option>
          <option value="desc">Desc</option>
        </select>
        <select name="filterField">
          <option value="">Filter field</option>
          ${table.fields.map((field) => `<option value="${field.name}">${field.label}</option>`).join('')}
        </select>
        <input name="filterValue" placeholder="Filter value" />
        <button type="submit">Apply</button>
      </form>
      <table class="table">
        <thead>
          <tr>
            ${table.fields.map((field) => `<th>${field.label}</th>`).join('')}
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${(records?.data || []).map((record) => `
            <tr>
              ${table.fields.map((field) => `<td>${record.values[field.name] ?? ''}</td>`).join('')}
              <td>
                <button data-view="${record.id}">View</button>
                ${writeAccess ? `<button data-edit="${record.id}">Edit</button>` : ''}
                ${writeAccess ? `<button data-delete="${record.id}">Delete</button>` : ''}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="toolbar">
        <button id="prev-page">Prev</button>
        <span>Page ${records?.page || 1} of ${Math.ceil((records?.total || 0) / (records?.pageSize || 1)) || 1}</span>
        <button id="next-page">Next</button>
      </div>
    </div>
  `;
  document.getElementById('list-filters').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const params = new URLSearchParams();
    if (form.search.value) params.set('search', form.search.value);
    if (form.sortField.value) params.set('sortField', form.sortField.value);
    if (form.sortDir.value) params.set('sortDir', form.sortDir.value);
    if (form.filterField.value && form.filterValue.value) {
      params.set(`filter_${form.filterField.value}`, form.filterValue.value);
    }
    const filtered = await apiFetch(`/records/${tableId}?${params.toString()}`);
    renderTableListWithData(tableId, filtered);
  });
  if (writeAccess) {
    document.getElementById('new-record').addEventListener('click', () => navigate(`/t/${tableId}/new`));
  }
  app.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/t/${tableId}/${button.getAttribute('data-view')}`));
  });
  app.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/t/${tableId}/${button.getAttribute('data-edit')}/edit`));
  });
  app.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await apiFetch(`/records/${tableId}/${button.getAttribute('data-delete')}`, { method: 'DELETE' });
      renderTableList(tableId);
    });
  });
  document.getElementById('prev-page').addEventListener('click', async () => {
    const page = Math.max((records?.page || 1) - 1, 1);
    const result = await apiFetch(`/records/${tableId}?page=${page}`);
    renderTableListWithData(tableId, result);
  });
  document.getElementById('next-page').addEventListener('click', async () => {
    const page = (records?.page || 1) + 1;
    const result = await apiFetch(`/records/${tableId}?page=${page}`);
    renderTableListWithData(tableId, result);
  });
}

async function renderRecordForm(tableId, recordId) {
  if (!canWrite()) {
    app.innerHTML = `<div class="card"><h2>Access denied</h2></div>`;
    return;
  }
  const table = state.tables.find((item) => item.id === tableId);
  if (!table) {
    app.innerHTML = `<div class="card"><h2>Table not found</h2></div>`;
    return;
  }
  let recordValues = {};
  if (recordId) {
    const record = await apiFetch(`/records/${tableId}/${recordId}`);
    recordValues = record?.values || {};
  }
  app.innerHTML = `
    <div class="card">
      <h2>${recordId ? 'Edit' : 'New'} ${table.label} Record</h2>
      <form id="record-form">
        ${table.fields.map((field) => {
          const value = recordValues[field.name] ?? '';
          if (field.type.baseType === 'text') {
            return `
              <label>${field.label}</label>
              <textarea name="${field.name}">${value}</textarea>
            `;
          }
          if (field.type.baseType === 'boolean') {
            return `
              <label>${field.label}</label>
              <select name="${field.name}">
                <option value="">Select</option>
                <option value="true" ${value === true ? 'selected' : ''}>True</option>
                <option value="false" ${value === false ? 'selected' : ''}>False</option>
              </select>
            `;
          }
          if (field.type.baseType === 'date') {
            return `
              <label>${field.label}</label>
              <input type="date" name="${field.name}" value="${value ? String(value).slice(0, 10) : ''}" />
            `;
          }
          if (field.type.baseType === 'datetime') {
            return `
              <label>${field.label}</label>
              <input type="datetime-local" name="${field.name}" value="${value ? String(value).slice(0, 16) : ''}" />
            `;
          }
          if (field.type.baseType === 'integer' || field.type.baseType === 'decimal') {
            return `
              <label>${field.label}</label>
              <input type="number" name="${field.name}" value="${value}" />
            `;
          }
          return `
            <label>${field.label}</label>
            <input name="${field.name}" value="${value}" />
          `;
        }).join('')}
        <button type="submit">Save</button>
      </form>
    </div>
  `;
  document.getElementById('record-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {};
    table.fields.forEach((field) => {
      payload[field.name] = event.target[field.name].value;
    });
    if (recordId) {
      await apiFetch(`/records/${tableId}/${recordId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch(`/records/${tableId}`, { method: 'POST', body: JSON.stringify(payload) });
    }
    navigate(`/t/${tableId}/list`);
  });
}

async function renderRecordDetail(tableId, recordId) {
  const table = state.tables.find((item) => item.id === tableId);
  if (!table) {
    app.innerHTML = `<div class="card"><h2>Table not found</h2></div>`;
    return;
  }
  const record = await apiFetch(`/records/${tableId}/${recordId}`);
  if (!record) return;
  app.innerHTML = `
    <div class="card">
      <h2>${table.label} Detail</h2>
      <ul>
        ${table.fields.map((field) => `
          <li><strong>${field.label}:</strong> ${record.values[field.name] ?? ''}</li>
        `).join('')}
      </ul>
      ${canWrite() ? '<button id="edit-record">Edit</button>' : ''}
    </div>
  `;
  const editButton = document.getElementById('edit-record');
  if (editButton) {
    editButton.addEventListener('click', () => navigate(`/t/${tableId}/${recordId}/edit`));
  }
}

async function renderTemplatesList() {
  if (!state.user?.roles?.includes('ADMIN')) {
    app.innerHTML = `<div class="card"><h2>Access denied</h2></div>`;
    return;
  }
  const templates = await apiFetch('/templates');
  app.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <h2>Templates</h2>
        <form id="template-form" class="toolbar">
          <input name="name" placeholder="Template name" required />
          <select name="tableId" required>
            ${state.tables.map((table) => `<option value="${table.id}">${table.label}</option>`).join('')}
          </select>
          <button type="submit">New Template</button>
        </form>
      </div>
      <div id="template-list"></div>
    </div>
  `;
  document.getElementById('template-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const template = await apiFetch('/templates', {
      method: 'POST',
      body: JSON.stringify({ name: form.name.value, tableId: form.tableId.value, layoutJson: [], html: '<div>{{field}}</div>', css: '' })
    });
    navigate(`/templates/${template.id}/designer`);
  });
  document.getElementById('template-list').innerHTML = (templates || []).map((template) => `
    <div>
      <strong>${template.name}</strong>
      <button data-edit="${template.id}">Design</button>
      <button data-preview="${template.id}">Preview</button>
    </div>
  `).join('');
  app.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/templates/${button.getAttribute('data-edit')}/designer`));
  });
  app.querySelectorAll('[data-preview]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/templates/${button.getAttribute('data-preview')}/preview`));
  });
}

async function renderTemplateDesigner(templateId) {
  if (!state.user?.roles?.includes('ADMIN')) {
    app.innerHTML = `<div class="card"><h2>Access denied</h2></div>`;
    return;
  }
  const template = await apiFetch(`/templates/${templateId}`);
  if (!template) {
    app.innerHTML = `<div class="card">Template not found</div>`;
    return;
  }
  const table = state.tables.find((item) => item.id === template.tableId);
  const fields = table?.fields || [];
  const layout = template.layoutJson || [];

  app.innerHTML = `
    <div class="card">
      <h2>Template Designer</h2>
      <div class="toolbar">
        <button id="toggle-code">Toggle Code Mode</button>
        <button id="save-template">Save</button>
      </div>
      <div class="grid">
        <div>
          <h3>Fields</h3>
          <div id="field-palette">
            ${fields.map((field) => `<div class="designer-field" data-field="${field.name}">${field.label}</div>`).join('')}
          </div>
        </div>
        <div>
          <h3>Canvas</h3>
          <div id="canvas" class="designer-canvas"></div>
        </div>
      </div>
      <div id="code-mode" class="hidden">
        <label>HTML</label>
        <textarea id="template-html" rows="6">${template.html}</textarea>
        <label>CSS</label>
        <textarea id="template-css" rows="6">${template.css}</textarea>
      </div>
    </div>
  `;

  const canvas = document.getElementById('canvas');
  canvas.innerHTML = layout.map((item) => `<div class="designer-field" data-field="${item}">${item}</div>`).join('');

  new Sortable(document.getElementById('field-palette'), {
    group: {
      name: 'fields',
      pull: 'clone',
      put: false
    },
    sort: false
  });

  new Sortable(canvas, {
    group: 'fields',
    animation: 150
  });

  document.getElementById('toggle-code').addEventListener('click', () => {
    document.getElementById('code-mode').classList.toggle('hidden');
  });

  document.getElementById('save-template').addEventListener('click', async () => {
    const items = Array.from(canvas.querySelectorAll('[data-field]')).map((el) => el.getAttribute('data-field'));
    const codeModeVisible = !document.getElementById('code-mode').classList.contains('hidden');
    const html = codeModeVisible
      ? document.getElementById('template-html')?.value || template.html
      : items.map((field) => `<div>{{${field}}}</div>`).join('');
    const css = codeModeVisible ? document.getElementById('template-css')?.value || template.css : template.css;
    await apiFetch(`/templates/${templateId}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: template.name,
        layoutJson: items,
        html,
        css
      })
    });
    alert('Saved');
  });
}

async function renderTemplatePreview(templateId) {
  if (!state.user?.roles?.includes('ADMIN')) {
    app.innerHTML = `<div class="card"><h2>Access denied</h2></div>`;
    return;
  }
  const previewUrl = `${apiBase}/templates/${templateId}/preview`;
  app.innerHTML = `
    <div class="card">
      <h2>Print Preview</h2>
      <iframe src="${previewUrl}" style="width:100%;min-height:500px;border:1px solid var(--border);"></iframe>
      <button onclick="window.print()">Print</button>
    </div>
  `;
}

async function renderRoute() {
  const path = window.location.pathname;
  if (!state.token && path !== '/login') {
    renderLogin();
    return;
  }
  if (path === '/login') {
    renderLogin();
    return;
  }

  userLabel.textContent = state.user ? `${state.user.displayName}` : '';
  logoutBtn.classList.remove('hidden');
  setNavMenus();

  if (path === '/') {
    renderHome();
    return;
  }
  if (path === '/admin') {
    renderAdmin();
    return;
  }
  if (path.startsWith('/t/')) {
    const parts = path.split('/').filter(Boolean);
    const tableId = parts[1];
    if (parts[2] === 'list') {
      renderTableList(tableId);
      return;
    }
    if (parts[2] === 'new') {
      renderRecordForm(tableId);
      return;
    }
    if (parts[3] === 'edit') {
      renderRecordForm(tableId, parts[2]);
      return;
    }
    if (parts[2]) {
      renderRecordDetail(tableId, parts[2]);
      return;
    }
  }
  if (path === '/templates') {
    renderTemplatesList();
    return;
  }
  if (path.startsWith('/templates/') && path.endsWith('/designer')) {
    const parts = path.split('/').filter(Boolean);
    renderTemplateDesigner(parts[1]);
    return;
  }
  if (path.startsWith('/templates/') && path.endsWith('/preview')) {
    const parts = path.split('/').filter(Boolean);
    renderTemplatePreview(parts[1]);
    return;
  }

  app.innerHTML = `<div class="card"><h2>Not found</h2></div>`;
}

async function hydrate() {
  if (!state.token) return;
  const user = await apiFetch('/auth/me');
  if (user?.user) {
    state.user = user.user;
  }
  const tables = await apiFetch('/meta/tables');
  const types = await apiFetch('/meta/types');
  const menus = await apiFetch('/meta/menus');
  state.tables = tables || [];
  state.types = types || [];
  state.menus = menus || [];
}

hydrate().then(renderRoute);
