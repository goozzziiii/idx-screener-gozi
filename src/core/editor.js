// A single native dialog at a time. Callers own the draft and commit boundary.
function element(parent, tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function action(parent, title, run) {
  const button = element(parent, 'button', title);
  button.type = 'button';
  button.onclick = run;
  return button;
}
function editor(id, title, tabs, save, cancel, initial) {
  const dialog = element(document.body, 'dialog');
  dialog.id = id;
  dialog.className = 'gozi-editor';
  dialog.setAttribute('aria-label', title);
  const header = element(dialog, 'header');
  element(header, 'strong', title);
  const nav = element(dialog, 'nav');
  const body = element(dialog, 'section');
  const error = element(dialog, 'output');
  const footer = element(dialog, 'footer');
  const tools = element(footer, 'div');
  function close() {
    dialog.close();
    dialog.remove();
  }
  function discard() { close(); cancel?.(); }
  action(header, '✕', discard).ariaLabel = 'Close';
  action(footer, 'Cancel', discard);
  action(footer, 'Apply', () => {
    if (!body.querySelector(':invalid') && save() !== false) close();
    else body.querySelector(':invalid')?.reportValidity();
  });
  dialog.oncancel = e => { e.preventDefault(); discard(); };
  dialog.onkeydown = e => e.stopPropagation();
  let active = initial || Object.keys(tabs)[0];
  function render() {
    body.replaceChildren();
    for (const btn of nav.children) btn.setAttribute('aria-selected', btn.textContent === active);
    tabs[active](body);
  }
  for (const name of Object.keys(tabs)) {
    action(nav, name, () => {
      const invalid = body.querySelector(':invalid');
      if (invalid) return invalid.reportValidity();
      active = name;
      render();
    });
  }
  render();
  dialog.showModal();
  return {dialog, tools, error, render};
}

// [key, caption, input type or option map, optional attributes]
function fields(parent, state, schema, change = () => {}) {
  for (const [key, caption, type = 'checkbox', attrs] of schema) {
    const label = element(parent, 'label', caption);
    const select = typeof type === 'object';
    const input = element(label, select ? 'select' : 'input');
    input.name = key;
    if (select) {
      for (const [value, label] of Object.entries(type)) input.add(new Option(label, value));
    } else input.type = type;
    if (type === 'checkbox') input.checked = state[key];
    else input.value = state[key] ?? '';
    if (type === 'number') input.required = true;
    Object.assign(input, attrs);
    input.oninput = () => {
      if (!input.validity.valid) return;
      state[key] = type === 'checkbox' ? input.checked :
        type === 'number' || type === 'range' ? input.valueAsNumber : input.value;
      change(key);
    };
  }
}
function escapeLabel(value) {
  const node=document.createElement('span');
  node.textContent=value;
  return node.innerHTML;
}

// Immediate actions commit individually. Closing the manager discards nothing.
function actionManager(id,title,tabs) {
  const manager=editor(id,title,tabs,()=>true);
  const footer=manager.dialog.querySelector('footer');
  footer.replaceChildren();
  action(footer,'Done',()=>manager.dialog.remove());
  return manager;
}
