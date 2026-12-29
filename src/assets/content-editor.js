(() => {
  'use strict';

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const state = clone(window.CONTENT_EDITOR_DATA || {});
  const visitorAnalytics = objectValue(window.CONTENT_EDITOR_ANALYTICS);
  const dirtySections = new Set();
  const pendingOperations = {
    site: new Set(),
    tech_stack: new Set(),
    projects: new Set(),
    milestones: new Set(),
    industry_experiences: new Set(),
  };
  const alphabeticalSort = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
  const sectionLabels = {
    site: 'Site & Profile',
    tech_stack: 'Tech Stack',
    projects: 'Projects',
    milestones: 'Milestones',
    industry_experiences: 'Industry Experience',
  };
  let activeDialogSection = '';
  const activePortfolioGroup = { projects: '', milestones: '' };
  let activeExperienceTab = 'achievements';
  let controlId = 0;
  let lastSavedMessage = '';

  state.site = objectValue(state.site);
  state.navigation = objectValue(state.navigation);
  state.ui = objectValue(state.ui);
  state.tech_stack = cleanTags(state.tech_stack);
  state.projects = arrayValue(state.projects);
  state.milestones = arrayValue(state.milestones);
  state.industry_experiences = objectValue(state.industry_experiences);
  state.industry_experiences.keyAchievements = arrayValue(state.industry_experiences.keyAchievements);
  state.industry_experiences.roles = arrayValue(state.industry_experiences.roles);

  const savedMetrics = {
    site: 0,
    tech_stack: sectionMetric('tech_stack'),
    projects: sectionMetric('projects'),
    milestones: sectionMetric('milestones'),
    industry_experiences: sectionMetric('industry_experiences'),
  };

  function arrayValue(value) {
    return Array.isArray(value) ? value : [];
  }

function objectValue(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function createElement(tag, attributes = {}, children = []) {
    const element = document.createElement(tag);
    Object.entries(attributes).forEach(([key, value]) => {
      if (key === 'className') element.className = value;
      else if (key === 'text') element.textContent = value;
      else if (key === 'dataset') Object.assign(element.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value !== undefined && value !== null) element[key] = value;
    });
    children.filter(Boolean).forEach((child) => element.append(child));
    return element;
  }

  function makeInput(value = '', placeholder = '', onInput = null) {
    const input = createElement('input', { value: String(value ?? ''), placeholder });
    if (onInput) input.addEventListener('input', () => onInput(input.value));
    return input;
  }

  function makeTextarea(value = '', className = '', onInput = null) {
    const textarea = createElement('textarea', { value: String(value ?? ''), className });
    if (onInput) textarea.addEventListener('input', () => onInput(textarea.value));
    return textarea;
  }

  function makeSelect(value, options, onChange) {
    const select = createElement('select');
    const values = options.map((option) => option.value);
    if (value && !values.includes(value)) {
      select.append(createElement('option', { value, text: value }));
    }
    options.forEach((option) => select.append(createElement('option', option)));
    select.value = value || options[0]?.value || '';
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  function makeField(labelText, control, className = '', meta = null) {
    if (!control.id) control.id = `editor-control-${++controlId}`;
    const label = createElement('label', { htmlFor: control.id, text: labelText });
    if (meta) label.append(meta);
    return createElement('div', { className: `field ${className}`.trim() }, [label, control]);
  }

  function makeButton(text, className = 'button', title = '') {
    return createElement('button', { type: 'button', className, text, title });
  }

  function makeIcon(name) {
    const paths = {
      up: 'M6 14l6-6 6 6',
      down: 'M6 10l6 6 6-6',
      delete: 'M5 7h14M9 7V4h6v3m2 0-1 13H8L7 7m3 4v5m4-5v5',
      chevron: 'M6 9l6 6 6-6',
    };
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    path.setAttribute('d', paths[name]);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return svg;
  }

  function toneFor(value) {
    const source = String(value || 'record');
    let hash = 0;
    for (let index = 0; index < source.length; index += 1) hash = ((hash << 5) - hash) + source.charCodeAt(index);
    return String(Math.abs(hash) % 6);
  }

  function makeGroupTab(label, count, tone, isActive, onClick) {
    const button = createElement('button', {
      type: 'button',
      className: `group-tab${isActive ? ' is-active' : ''}`,
      dataset: { tone },
    }, [
      createElement('span', { text: label }),
      createElement('strong', { text: count }),
    ]);
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(isActive));
    button.addEventListener('click', onClick);
    return button;
  }

  function emptyState(message) {
    return createElement('div', { className: 'empty-state', text: message });
  }

  function setAtPath(path, value) {
    const parts = path.split('.');
    let target = state;
    parts.slice(0, -1).forEach((part) => {
      target[part] = objectValue(target[part]);
      target = target[part];
    });
    target[parts.at(-1)] = value;
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value);
  }

  function sectionMetric(section) {
    if (section === 'tech_stack') return arrayValue(state.tech_stack).length;
    if (section === 'projects') return arrayValue(state.projects).length;
    if (section === 'milestones') return arrayValue(state.milestones).length;
    if (section === 'industry_experiences') {
      const industry = objectValue(state.industry_experiences);
      return arrayValue(industry.keyAchievements).length + arrayValue(industry.roles).length;
    }
    return 0;
  }

  function updateCounts() {
    const industry = state.industry_experiences;
    const achievements = industry.keyAchievements.length;
    const roles = industry.roles.length;
    setText('techCount', state.tech_stack.length);
    setText('projectsCount', state.projects.length);
    setText('milestonesCount', state.milestones.length);
    setText('experienceCount', achievements + roles);
    setText('achievementsCount', achievements);
    setText('rolesCount', roles);
    setText('achievementTabCount', achievements);
    setText('roleTabCount', roles);
    setText('navTechCount', state.tech_stack.length);
    setText('navProjectsCount', state.projects.length);
    setText('navMilestonesCount', state.milestones.length);
    setText('navExperienceCount', achievements + roles);
  }

  function renderVisitorAnalytics() {
    const today = Math.max(0, Number(visitorAnalytics.today) || 0);
    const total = Math.max(0, Number(visitorAnalytics.total) || 0);
    setText('visitorTodayCount', today.toLocaleString());
    setText('visitorTotalCount', total.toLocaleString());

    const container = document.getElementById('visitorChart');
    if (!container) return;

    const labels = arrayValue(visitorAnalytics.labels).map((label) => String(label ?? ''));
    const sourceValues = arrayValue(visitorAnalytics.values);
    const values = labels.map((_, index) => {
      const value = Number(sourceValues[index]);
      return Number.isFinite(value) ? Math.max(0, value) : 0;
    });
    container.replaceChildren();
    if (!labels.length) {
      container.append(emptyState('No monthly visitor data is available.'));
      return;
    }

    const width = 760;
    const height = 250;
    const padding = { top: 24, right: 16, bottom: 42, left: 42 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const baseline = padding.top + chartHeight;
    const maxValue = Math.max(1, ...values);
    const slotWidth = chartWidth / labels.length;
    const barWidth = Math.min(40, slotWidth * 0.52);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const makeSvgElement = (tag, attributes = {}) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
      return element;
    };
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Monthly visits for ${labels.join(', ')}`);
    const title = makeSvgElement('title');
    title.textContent = 'Monthly portfolio visits';
    svg.append(title);

    const tickValues = [...new Set([0, Math.ceil(maxValue / 2), maxValue])];
    tickValues.forEach((value) => {
      const y = baseline - (value / maxValue) * chartHeight;
      svg.append(makeSvgElement('line', {
        class: 'visitor-chart-grid-line',
        x1: padding.left,
        x2: width - padding.right,
        y1: y,
        y2: y,
      }));
      const tickLabel = makeSvgElement('text', {
        class: 'visitor-chart-axis-label',
        x: padding.left - 8,
        y: y + 3,
        'text-anchor': 'end',
      });
      tickLabel.textContent = String(value);
      svg.append(tickLabel);
    });

    labels.forEach((label, index) => {
      const value = values[index];
      const barHeight = (value / maxValue) * chartHeight;
      const x = padding.left + slotWidth * (index + 0.5) - barWidth / 2;
      const bar = makeSvgElement('rect', {
        class: 'visitor-chart-bar',
        x,
        y: baseline - barHeight,
        width: barWidth,
        height: barHeight,
        rx: 2,
      });
      const barTitle = makeSvgElement('title');
      barTitle.textContent = `${label}: ${value} visits`;
      bar.append(barTitle);
      svg.append(bar);

      const valueLabel = makeSvgElement('text', {
        class: 'visitor-chart-value',
        x: x + barWidth / 2,
        y: Math.max(padding.top - 4, baseline - barHeight - 8),
        'text-anchor': 'middle',
      });
      valueLabel.textContent = String(value);
      svg.append(valueLabel);

      const monthLabel = makeSvgElement('text', {
        class: 'visitor-chart-axis-label',
        x: padding.left + slotWidth * (index + 0.5),
        y: baseline + 22,
        'text-anchor': 'middle',
      });
      monthLabel.textContent = label;
      svg.append(monthLabel);
    });

    container.append(svg);
  }

  function updateOverview() {
    const overview = document.querySelector('.save-overview');
    const label = document.getElementById('saveOverview');
    const count = dirtySections.size;
    overview?.classList.toggle('is-dirty', count > 0);
    if (!label) return;
    if (count > 0) {
      label.textContent = `${count} unsaved ${count === 1 ? 'section' : 'sections'}`;
    } else {
      label.textContent = lastSavedMessage || 'All changes saved';
    }
  }

  function markDirty(section, operation = 'edit') {
    dirtySections.add(section);
    pendingOperations[section]?.add(operation);
    const card = document.querySelector(`[data-section-card="${section}"]`);
    const status = document.querySelector(`[data-status="${section}"]`);
    const saveButton = document.querySelector(`[data-save-section="${section}"]`);
    card?.classList.add('is-dirty');
    if (status) {
      status.textContent = 'Unsaved changes';
      status.className = 'section-status is-dirty';
    }
    if (saveButton) saveButton.disabled = false;
    updateOverview();
  }

  function markClean(section, message) {
    dirtySections.delete(section);
    pendingOperations[section]?.clear();
    const card = document.querySelector(`[data-section-card="${section}"]`);
    const status = document.querySelector(`[data-status="${section}"]`);
    const saveButton = document.querySelector(`[data-save-section="${section}"]`);
    card?.classList.remove('is-dirty');
    if (status) {
      status.textContent = message;
      status.className = 'section-status is-success';
    }
    if (saveButton) saveButton.disabled = true;
    updateOverview();
  }

  function showError(section, message) {
    const status = document.querySelector(`[data-status="${section}"]`);
    if (status) {
      status.textContent = message;
      status.className = 'section-status is-error';
    }
  }

  function showToast(message, isError = false) {
    if (typeof window.Swal !== 'undefined') {
      window.Swal.fire({
        title: isError ? 'Save failed' : 'Saved',
        text: message,
        icon: isError ? 'error' : 'success',
        timer: isError ? 5000 : 2400,
        showConfirmButton: false,
      });
      return;
    }
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const toast = createElement('div', { className: `toast${isError ? ' is-error' : ''}`, text: message });
    region.append(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  function cleanTags(tags) {
    const cleaned = [];
    arrayValue(tags).forEach((tag) => {
      const value = String(tag ?? '').trim();
      if (value && !cleaned.some((existing) => alphabeticalSort.compare(existing, value) === 0)) {
        cleaned.push(value);
      }
    });
    return cleaned.sort((first, second) => alphabeticalSort.compare(first, second));
  }

  function prepareSection(section) {
    if (section === 'tech_stack') {
      state.tech_stack = cleanTags(state.tech_stack);
      renderTechStack();
    }
    if (section === 'projects' || section === 'milestones') {
      state[section].forEach((item) => {
        if (Array.isArray(item.techStack)) item.techStack = cleanTags(item.techStack);
      });
      renderPortfolioSection(section);
    }
  }

  function successMessage(section, previousMetric) {
    const added = Math.max(0, sectionMetric(section) - previousMetric);
    if (added > 0) {
      if (section === 'tech_stack') return 'New Tech Stack saved';
      if (section === 'projects') return added === 1 ? 'New Project saved' : `${added} new Projects saved`;
      if (section === 'milestones') return added === 1 ? 'New Milestone saved' : `${added} new Milestones saved`;
      if (section === 'industry_experiences') return 'New Industry Experience saved';
    }
    return `${sectionLabels[section]} updated`;
  }

  async function readSaveResponse(response) {
    const body = await response.text();
    if (!body.trim()) {
      throw new Error(`The save endpoint returned an empty response (HTTP ${response.status}). Refresh to verify the saved data.`);
    }

    let result;
    try {
      result = JSON.parse(body);
    } catch {
      const parsed = new DOMParser().parseFromString(body, 'text/html');
      const serverDetail = String(parsed.body?.textContent || body)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240);
      const detail = serverDetail ? ` Server detail: ${serverDetail}` : '';
      throw new Error(`The save endpoint returned invalid JSON (HTTP ${response.status}).${detail} Refresh to verify the saved data.`);
    }

    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new Error(`The save endpoint returned an unexpected JSON value (HTTP ${response.status}). Refresh to verify the saved data.`);
    }
    return result;
  }

  async function saveSection(section, button) {
    if (section === 'projects' || section === 'milestones') {
      for (const item of arrayValue(state[section])) {
        if (section === 'projects' && !String(item.description || '').trim()) {
          showError(section, 'Every project needs a description.');
          showToast('Every project needs a description.', true);
          return;
        }
        if (section === 'projects' && (item.view_type || 'none') !== 'none' && !String(item.view_target || '').trim()) {
          const msg = `${item.title || 'Project'}: View Project destination is required.`;
          showError(section, msg);
          showToast(msg, true);
          return;
        }
        if (section === 'milestones' && item.link_type && item.link_type !== 'none' && !String(item.link_target || '').trim()) {
          showError(section, 'Milestone link target is required.');
          showToast('Milestone link target is required.', true);
          return;
        }
      }
    }
    const operations = [...(pendingOperations[section] || [])];
    const operationText = operations.length ? operations.join(', ') : 'edit';
    if (!await confirmDialog(`Confirm ${sectionLabels[section]} save?`, `Pending operations: ${operationText}`, 'Save')) {
      return;
    }

    prepareSection(section);
    const previousMetric = savedMetrics[section];
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'Saving...';

    try {
      const response = await fetch(window.location.pathname, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '',
        },
        body: JSON.stringify({ ...state, section, operations }),
      });
      const result = await readSaveResponse(response);
      if (!response.ok || !result.ok || result.persisted !== true) {
        throw new Error(arrayValue(result.errors).join(' ') || result.logError || 'Save failed.');
      }
      if (result.logStored !== true) {
        throw new Error(result.logError || 'The audit log was not stored. The save was not committed.');
      }

      const message = successMessage(section, previousMetric);
      savedMetrics[section] = sectionMetric(section);
      const savedTime = result.savedAt ? new Date(result.savedAt) : new Date();
      const time = savedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      lastSavedMessage = `Saved at ${time}`;
      markClean(section, message);
      showToast(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Save failed.';
      showError(section, message);
      showToast(message, true);
      button.disabled = false;
    } finally {
      button.textContent = originalText;
    }
  }

  function confirmRemoval(label) {
    return confirmDialog(`Delete ${label}?`, 'This item will be removed from the editor. Save to make the deletion live.', 'Delete', true);
  }

  function confirmAddition(label) {
    return confirmDialog(`Add ${label}?`, `Are you sure you want to add ${label}?`, 'Add');
  }

  async function confirmDialog(title, text, confirmButtonText, isDanger = false) {
    if (typeof window.Swal !== 'undefined') {
      const result = await window.Swal.fire({
        title,
        text,
        icon: isDanger ? 'warning' : 'question',
        showCancelButton: true,
        confirmButtonText,
        cancelButtonText: 'Cancel',
        confirmButtonColor: isDanger ? '#7a3430' : '#30363b',
        cancelButtonColor: '#dcd9d0',
      });
      return result.isConfirmed;
    }
    const dialog = document.getElementById('confirmDialog');
    if (!dialog || typeof dialog.showModal !== 'function') {
      return window.confirm(`${title}\n\n${text}`);
    }

    const titleElement = document.getElementById('confirmDialogTitle');
    const textElement = document.getElementById('confirmDialogText');
    const kickerElement = document.getElementById('confirmDialogKicker');
    const acceptButton = document.getElementById('acceptConfirmDialog');
    const cancelButton = document.getElementById('cancelConfirmDialog');
    const closeButton = document.getElementById('closeConfirmDialog');
    const form = document.getElementById('confirmDialogForm');

    titleElement.textContent = title;
    textElement.textContent = text;
    kickerElement.textContent = isDanger ? 'Danger zone' : 'Confirm action';
    acceptButton.textContent = confirmButtonText;
    acceptButton.classList.toggle('button-danger', isDanger);
    acceptButton.classList.toggle('button-primary', !isDanger);
    dialog.classList.toggle('is-danger', isDanger);

    return new Promise((resolve) => {
      let resolved = false;
      const finish = (value) => {
        if (resolved) return;
        resolved = true;
        cleanup();
        if (dialog.open) dialog.close();
        resolve(value);
      };
      const cleanup = () => {
        form.removeEventListener('submit', onSubmit);
        cancelButton.removeEventListener('click', onCancel);
        closeButton.removeEventListener('click', onCancel);
        dialog.removeEventListener('click', onBackdropClick);
        dialog.removeEventListener('cancel', onDialogCancel);
        dialog.removeEventListener('close', onDialogClose);
      };
      const onSubmit = (event) => {
        event.preventDefault();
        finish(true);
      };
      const onCancel = () => finish(false);
      const onDialogCancel = (event) => {
        event.preventDefault();
        finish(false);
      };
      const onDialogClose = () => finish(false);
      const onBackdropClick = (event) => {
        if (event.target === event.currentTarget) finish(false);
      };

      form.addEventListener('submit', onSubmit);
      cancelButton.addEventListener('click', onCancel);
      closeButton.addEventListener('click', onCancel);
      dialog.addEventListener('click', onBackdropClick);
      dialog.addEventListener('cancel', onDialogCancel);
      dialog.addEventListener('close', onDialogClose);
      dialog.showModal();
      acceptButton.focus();
    });
  }

  function swapItems(items, firstIndex, secondIndex) {
    [items[firstIndex], items[secondIndex]] = [items[secondIndex], items[firstIndex]];
  }

  function moveItem(items, index, direction, section, render) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    swapItems(items, index, target);
    markDirty(section, 'reorder');
    render();
  }

  function moveGroupedItem(items, index, groupIndexes, direction, section) {
    const position = groupIndexes.indexOf(index);
    const targetPosition = position + direction;
    if (targetPosition < 0 || targetPosition >= groupIndexes.length) return;
    swapItems(items, index, groupIndexes[targetPosition]);
    markDirty(section, 'reorder');
    renderPortfolioSection(section);
  }

  function recordShell(index, title, controls, toneSeed = '') {
    const card = createElement('article', { className: 'record-card', dataset: { tone: toneFor(toneSeed || index) } });
    const heading = createElement('div', { className: 'record-heading' }, [
      createElement('span', { className: 'record-index', text: String(index + 1).padStart(2, '0') }),
      createElement('p', { className: 'record-title', text: title || 'Untitled record' }),
    ]);
    const chevron = makeButton('', 'icon-button accordion-chevron', 'Expand or collapse');
    chevron.append(makeIcon('chevron'));
    chevron.setAttribute('aria-expanded', 'false');
    chevron.setAttribute('aria-label', 'Expand record');
    const toolbarControls = [...controls, chevron];
    const toolbar = createElement('header', { className: 'record-toolbar' }, [
      heading,
      createElement('div', { className: 'record-controls' }, toolbarControls),
    ]);
    const body = createElement('div', { className: 'record-body', hidden: true });
    chevron.addEventListener('click', () => {
      const willExpand = body.hidden;
      body.hidden = !willExpand;
      card.classList.toggle('is-expanded', willExpand);
      chevron.setAttribute('aria-expanded', String(willExpand));
      chevron.setAttribute('aria-label', willExpand ? 'Collapse record' : 'Expand record');
    });
    heading.addEventListener('click', () => chevron.click());
    card.append(toolbar, body);
    return { card, body, titlePreview: heading.lastElementChild };
  }

  function createReorderControls(canMoveUp, canMoveDown, onUp, onDown, onDelete) {
    const up = makeButton('', 'icon-button', 'Move up');
    const down = makeButton('', 'icon-button', 'Move down');
    const remove = makeButton('Delete', 'button button-danger delete-button', 'Delete record');
    up.setAttribute('aria-label', 'Move up');
    down.setAttribute('aria-label', 'Move down');
    up.append(makeIcon('up'));
    down.append(makeIcon('down'));
    remove.prepend(makeIcon('delete'));
    up.disabled = !canMoveUp;
    down.disabled = !canMoveDown;
    up.addEventListener('click', onUp);
    down.addEventListener('click', onDown);
    remove.addEventListener('click', onDelete);
    return [up, down, remove];
  }

  function createTokenEditor(item, section, path = 'techStack', label = 'Technologies', singular = 'technology', addLabel = '+ Add tech') {
    const panel = createElement('div', { className: 'record-subpanel' });
    const list = createElement('div', { className: 'token-list' });
    const add = makeButton(addLabel, 'button button-quiet');
    const heading = createElement('div', { className: 'subpanel-heading' }, [
      createElement('strong', { text: label }),
      add,
    ]);

    function render() {
      list.replaceChildren();
      const values = arrayValue(item[path]);
      if (!values.length) {
        list.append(emptyState(`No ${label.toLowerCase()} assigned.`));
        return;
      }
      values.forEach((tag, index) => {
        const input = makeInput(tag, singular, (value) => {
          values[index] = value;
          markDirty(section);
        });
        input.addEventListener('change', async () => {
          if (input.value.trim() !== '' || String(tag).trim() === '') return;
          if (!await confirmRemoval(`${singular} "${tag}"`)) {
            values[index] = tag;
            input.value = tag;
            return;
          }
          values.splice(index, 1);
          markDirty(section, 'delete');
          render();
        });
        const remove = makeButton('x', 'icon-button button-danger', `Remove ${singular}`);
        remove.addEventListener('click', async () => {
          if (!await confirmRemoval(`${singular} "${tag || index + 1}"`)) return;
          values.splice(index, 1);
          markDirty(section, 'delete');
          render();
        });
        list.append(createElement('div', { className: 'token-row' }, [input, remove]));
      });
    }

    add.addEventListener('click', async () => {
      if (!await confirmAddition(`a ${singular} to this record`)) return;
      if (!Array.isArray(item[path])) item[path] = [];
      item[path].unshift('');
      markDirty(section, 'add');
      render();
      list.querySelector('input')?.focus();
    });
    panel.append(heading, list);
    render();
    return panel;
  }

  async function uploadFile(file, kind) {
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file, file.name || (kind === 'photo' ? 'project-photo.jpg' : 'attachment.pdf'));
    const response = await fetch('portfoliocms.php?action=upload', { method: 'POST', credentials: 'same-origin', body: form });
    const result = await response.json();
    if (!response.ok || result.ok !== true || typeof result.path !== 'string') throw new Error(result.error || 'Upload failed.');
    return result.path;
  }

  function resizeProjectPhoto(file, maxWidth, format) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const objectUrl = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) return reject(new Error('Your browser could not resize this image.'));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Your browser could not encode this image.')), format, 0.82);
      };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Could not open this image.')); };
      image.src = objectUrl;
    });
  }

  function destinationEditor(item, section, typeKey, targetKey, options, label) {
    const panel = createElement('div', { className: 'record-subpanel' });
    const controls = createElement('div', { className: 'record-fields' });
    if (typeKey === 'link_type' && item.link_target === undefined) item.link_target = '';
    const type = makeSelect(item[typeKey] || options[0].value, options, (value) => {
      item[typeKey] = value;
      render();
      markDirty(section);
    });
    function render() {
      controls.replaceChildren(makeField(`${label} type`, type));
      const selected = item[typeKey] || options[0].value;
      if (selected === 'none') return;
      let targetKind = selected;
      let targetType = selected === 'url' || selected === 'profile' ? 'url' : 'file';
      let targetOptions = null;
      if (typeKey === 'link_type' && selected === 'certificate') {
        targetKind = item.link_target_type === 'file' ? 'file' : 'url';
        targetOptions = makeSelect(targetKind, [
          { value: 'url', text: 'External URL' }, { value: 'file', text: 'Uploaded file' },
        ], (value) => {
          item.link_target_type = value;
          render();
          markDirty(section);
        });
        targetType = targetKind === 'url' ? 'url' : 'text';
      }
      const target = makeInput(item[targetKey] || '', targetType === 'url' ? 'https://example.com' : 'uploads/attachments/...', (value) => {
        item[targetKey] = value;
        markDirty(section);
      });
      if (targetType === 'url') target.type = 'url';
      const field = makeField(targetKind === 'file' ? 'Uploaded file path' : 'URL', target);
      controls.append(field);
      if (targetOptions) controls.append(makeField('Certificate destination', targetOptions));
      if (targetKind === 'file') {
        const picker = createElement('input', { type: 'file', accept: '.pdf,.doc,.docx,.ppt,.pptx,.zip' });
        picker.addEventListener('change', async () => {
          const file = picker.files?.[0];
          if (!file) return;
          try {
            const path = await uploadFile(file, 'attachment');
            item[targetKey] = path;
            target.value = path;
            markDirty(section);
          } catch (error) { showToast(error.message || 'Upload failed.', true); }
        });
        field.append(createElement('div', { className: 'upload-control' }, [picker]));
      }
    }
    render();
    panel.append(createElement('div', { className: 'subpanel-heading' }, [createElement('strong', { text: label })]), controls);
    return panel;
  }
  function createPortfolioCard(section, item, index, groupIndexes) {
    const items = state[section];
    const groupPosition = groupIndexes.indexOf(index);
    const singular = section === 'projects' ? 'project' : 'milestone';
    const controls = createReorderControls(
      groupPosition > 0,
      groupPosition < groupIndexes.length - 1,
      () => moveGroupedItem(items, index, groupIndexes, -1, section),
      () => moveGroupedItem(items, index, groupIndexes, 1, section),
      async () => {
        if (!await confirmRemoval(`${singular} "${item.title || `#${index + 1}`}"`)) return;
        items.splice(index, 1);
        markDirty(section, 'delete');
        renderPortfolioSection(section);
      }
    );
    const shell = recordShell(index, item.title, controls, item.group);
    const title = makeInput(item.title ?? '', `${singular} title`, (value) => {
      item.title = value;
      shell.titlePreview.textContent = value || 'Untitled record';
      markDirty(section);
    });
    const group = makeInput(item.group ?? '', 'Group', (value) => {
      item.group = value;
      markDirty(section);
    });
    group.addEventListener('change', () => {
      activePortfolioGroup[section] = group.value.trim() || 'Ungrouped';
      renderPortfolioSection(section);
    });
    const description = makeTextarea(item.description ?? '', 'record-description', (value) => {
      item.description = value;
      markDirty(section);
    });
    const descriptionControl = makeField('Description (Markdown and text)', description);
    const photoWidth = makeSelect('900', [
      { value: '600', text: '600 px' }, { value: '900', text: '900 px' }, { value: '1200', text: '1200 px' },
    ], () => {});
    const photoFormat = makeSelect('image/jpeg', [
      { value: 'image/jpeg', text: 'JPEG' }, { value: 'image/webp', text: 'WebP' },
    ], () => {});
    const photoPicker = createElement('input', { type: 'file', accept: 'image/*', hidden: true });
    const photoButton = makeButton('Upload Photo', 'button button-quiet');
    photoButton.addEventListener('click', () => photoPicker.click());
    photoPicker.addEventListener('change', async () => {
      const file = photoPicker.files?.[0];
      if (!file) return;
      try {
        const blob = await resizeProjectPhoto(file, Number(photoWidth.value), photoFormat.value);
        const ext = photoFormat.value === 'image/webp' ? 'webp' : 'jpg';
        const resized = new File([blob], `project-photo.${ext}`, { type: photoFormat.value });
        const path = await uploadFile(resized, 'photo');
        const snippet = `![caption](${path})`;
        const start = description.selectionStart ?? description.value.length;
        const end = description.selectionEnd ?? start;
        const prefix = start > 0 && description.value[start - 1] !== '\n' ? '\n' : '';
        const suffix = end < description.value.length && description.value[end] !== '\n' ? '\n' : '';
        description.value = `${description.value.slice(0, start)}${prefix}${snippet}${suffix}${description.value.slice(end)}`;
        item.description = description.value;
        const cursor = start + prefix.length + snippet.length;
        description.focus();
        description.setSelectionRange(cursor, cursor);
        markDirty(section);
      } catch (error) { showToast(error.message || 'Photo upload failed.', true); }
      finally { photoPicker.value = ''; }
    });
    const photoControls = createElement('div', { className: 'upload-control' }, [photoWidth, photoFormat, photoButton, photoPicker]);
    const isPublic = createElement('input', { type: 'checkbox', checked: item.is_public !== false });
    isPublic.addEventListener('change', () => { item.is_public = isPublic.checked; markDirty(section); });
    const visibility = makeField('Public', isPublic, 'toggle-field');
    let destination;
    if (section === 'projects') {
      item.is_public = item.is_public !== false;
      item.view_type = ['url', 'file', 'none'].includes(item.view_type) ? item.view_type : 'none';
      item.view_target = String(item.view_target || '');
      destination = destinationEditor(item, section, 'view_type', 'view_target', [
        { value: 'none', text: 'No destination' }, { value: 'url', text: 'External URL' }, { value: 'file', text: 'Uploaded file' },
      ], 'View Project');
    } else {
      item.link_type = ['none', 'certificate', 'profile'].includes(item.link_type) ? item.link_type : 'none';
      item.link_target = String(item.link_target || '');
      destination = destinationEditor(item, section, 'link_type', 'link_target', [
        { value: 'none', text: 'No link' }, { value: 'certificate', text: 'Certificate' }, { value: 'profile', text: 'Profile' },
      ], 'Milestone link');
    }

    shell.body.append(
      createElement('div', { className: 'record-fields' }, [
        makeField('Title', title),
        makeField('Group', group),
      ]),
      createElement('div', { className: 'description-editor' }, [descriptionControl, photoControls]),
      ...(section === 'projects' ? [visibility] : []),
      destination,
      createTokenEditor(item, section)
    );
    return shell.card;
  }

  function renderPortfolioSection(section) {
    const container = document.getElementById(section === 'projects' ? 'projectsList' : 'milestonesList');
    const items = arrayValue(state[section]);
    container.replaceChildren();
    updateCounts();
    if (!items.length) {
      container.append(emptyState(`No ${section} yet.`));
      return;
    }

    const groups = new Map();
    items.forEach((itemValue, index) => {
      const item = objectValue(itemValue);
      items[index] = item;
      const group = String(item.group ?? '').trim() || 'Ungrouped';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(index);
    });

    const groupNames = [...groups.keys()];
    if (!groups.has(activePortfolioGroup[section])) activePortfolioGroup[section] = groupNames[0];

    const tabs = createElement('div', {
      className: 'group-tabs',
    });
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', section === 'projects' ? 'Project groups' : 'Milestone groups');
    groupNames.forEach((group) => {
      const isActive = group === activePortfolioGroup[section];
      tabs.append(makeGroupTab(group, groups.get(group).length, toneFor(group), isActive, () => {
        activePortfolioGroup[section] = group;
        renderPortfolioSection(section);
      }));
    });

    const activeGroup = activePortfolioGroup[section];
    const activeIndexes = groups.get(activeGroup);
    const grid = createElement('div', { className: 'record-grid' });
    activeIndexes.forEach((index) => grid.append(createPortfolioCard(section, items[index], index, activeIndexes)));
    const heading = createElement('header', { className: 'group-heading' }, [
      createElement('div', {}, [
        createElement('h3', { text: activeGroup }),
        createElement('p', { text: `${activeIndexes.length} ${activeIndexes.length === 1 ? 'record' : 'records'}` }),
      ]),
      createElement('code', { text: section === 'projects' ? 'PROJECT GROUP' : 'MILESTONE GROUP' }),
    ]);
    container.append(tabs, createElement('section', { className: 'group-block' }, [heading, grid]));
  }

  function renderTechStack() {
    const container = document.getElementById('techStackList');
    container.replaceChildren();
    updateCounts();
    if (!state.tech_stack.length) {
      container.append(emptyState('No technologies yet.'));
      return;
    }
    state.tech_stack.forEach((tag, index) => {
      const input = makeInput(tag, 'Technology', (value) => {
        state.tech_stack[index] = value;
        markDirty('tech_stack');
      });
        input.addEventListener('change', async () => {
          if (input.value.trim() === '' && String(tag).trim() !== '') {
            if (!await confirmRemoval(`technology "${tag}"`)) {
              state.tech_stack[index] = tag;
              input.value = tag;
              return;
            }
            state.tech_stack.splice(index, 1);
            markDirty('tech_stack', 'delete');
            renderTechStack();
          return;
        }
        state.tech_stack = cleanTags(state.tech_stack);
        renderTechStack();
      });
      const remove = makeButton('x', 'icon-button button-danger', 'Remove technology');
      remove.addEventListener('click', async () => {
        if (!await confirmRemoval(`technology "${tag || index + 1}"`)) return;
        state.tech_stack.splice(index, 1);
        markDirty('tech_stack', 'delete');
        renderTechStack();
      });
      container.append(createElement('div', { className: 'token-row' }, [input, remove]));
    });
  }

  function renderAchievements() {
    const container = document.getElementById('achievementsList');
    const items = state.industry_experiences.keyAchievements;
    container.replaceChildren();
    updateCounts();
    if (!items.length) {
      container.append(emptyState('No achievements yet.'));
      return;
    }

    items.forEach((itemValue, index) => {
      const item = objectValue(itemValue);
      items[index] = item;
      const controls = createReorderControls(
        index > 0,
        index < items.length - 1,
        () => moveItem(items, index, -1, 'industry_experiences', renderAchievements),
        () => moveItem(items, index, 1, 'industry_experiences', renderAchievements),
        async () => {
          if (!await confirmRemoval(`achievement "${item.title || `#${index + 1}`}"`)) return;
          items.splice(index, 1);
          markDirty('industry_experiences', 'delete');
          renderAchievements();
        }
      );
      const shell = recordShell(index, item.title, controls, `achievement-${index}`);
      const title = makeInput(item.title ?? '', 'Achievement title', (value) => {
        item.title = value;
        shell.titlePreview.textContent = value || 'Untitled achievement';
        markDirty('industry_experiences');
      });
      const summary = makeTextarea(item.summary ?? '', 'achievement-summary', (value) => {
        item.summary = value;
        markDirty('industry_experiences');
      });
      shell.body.append(makeField('Title', title), makeField('Summary', summary));
      container.append(shell.card);
    });
  }

  function setExperienceTab(tab) {
    activeExperienceTab = tab;
    document.querySelectorAll('[data-experience-tab]').forEach((button) => {
      const isActive = button.dataset.experienceTab === tab;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-selected', String(isActive));
      button.tabIndex = isActive ? 0 : -1;
    });
    document.querySelectorAll('[data-experience-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.experiencePanel !== tab;
    });
  }

  function renderRoles() {
    const container = document.getElementById('rolesList');
    const items = state.industry_experiences.roles;
    container.replaceChildren();
    updateCounts();
    if (!items.length) {
      container.append(emptyState('No career roles yet.'));
      return;
    }

    items.forEach((itemValue, index) => {
      const item = objectValue(itemValue);
      items[index] = item;
      const controls = createReorderControls(
        index > 0,
        index < items.length - 1,
        () => moveItem(items, index, -1, 'industry_experiences', renderRoles),
        () => moveItem(items, index, 1, 'industry_experiences', renderRoles),
        async () => {
          if (!await confirmRemoval(`role "${item.role || `#${index + 1}`}"`)) return;
          items.splice(index, 1);
          markDirty('industry_experiences', 'delete');
          renderRoles();
        }
      );
      const shell = recordShell(index, item.role, controls, `role-${index}`);
      const role = makeInput(item.role ?? '', 'Role title', (value) => {
        item.role = value;
        shell.titlePreview.textContent = value || 'Untitled role';
        markDirty('industry_experiences');
      });
      const from = makeInput(item.from ?? '', 'From', (value) => {
        item.from = value;
        markDirty('industry_experiences');
      });
      const to = makeInput(item.to ?? '', 'To', (value) => {
        item.to = value;
        markDirty('industry_experiences');
      });
      const current = createElement('input', { type: 'checkbox', checked: item.current === true });
      current.addEventListener('change', () => {
        item.current = current.checked;
        markDirty('industry_experiences');
      });
      const scope = makeTextarea(item.scope ?? '', 'role-scope', (value) => {
        item.scope = value;
        markDirty('industry_experiences');
      });
      const skills = createTokenEditor(item, 'industry_experiences', 'skills', 'Skills', 'skill', '+ Add skill');
      shell.body.append(
        createElement('div', { className: 'field-grid field-grid-3' }, [
          makeField('Role', role),
          makeField('From', from),
          makeField('To', to),
        ]),
        createElement('label', { className: 'current-control' }, [
          current,
          createElement('span', { text: 'Mark as current role' }),
        ]),
        makeField('Scope and responsibilities', scope),
        skills
      );
      container.append(shell.card);
    });
  }

  function existingGroups(section) {
    const groups = [];
    state[section].forEach((item) => {
      const group = String(item?.group ?? '').trim();
      if (group && !groups.includes(group)) groups.push(group);
    });
    return groups;
  }

  function toggleNewGroupField() {
    const select = document.getElementById('entryGroupSelect');
    const field = document.getElementById('newGroupField');
    field.hidden = select.value !== '__new__';
    if (!field.hidden) document.getElementById('entryNewGroup').focus();
  }

  function openAddDialog(section) {
    activeDialogSection = section;
    const dialog = document.getElementById('addEntryDialog');
    const select = document.getElementById('entryGroupSelect');
    const groups = existingGroups(section);
    const singular = section === 'projects' ? 'project' : 'milestone';
    document.getElementById('addEntryTitle').textContent = `Add ${singular}`;
    document.getElementById('confirmEntryAdd').textContent = `Add ${singular}`;
    document.getElementById('entryNewGroup').value = '';
    document.getElementById('entryDialogError').textContent = '';
    select.replaceChildren();
    groups.forEach((group) => select.append(createElement('option', { value: group, text: group })));
    select.append(createElement('option', { value: '__new__', text: '+ Create a new group' }));
    if (!groups.length) select.value = '__new__';
    toggleNewGroupField();
    dialog.showModal();
  }

  function closeAddDialog() {
    document.getElementById('addEntryDialog').close();
    activeDialogSection = '';
  }

  document.querySelectorAll('[data-path]').forEach((control) => {
    const eventName = control.tagName === 'SELECT' ? 'change' : 'input';
    control.addEventListener(eventName, () => {
      setAtPath(control.dataset.path, control.type === 'checkbox' ? control.checked : control.value);
      markDirty(control.dataset.section);
    });
  });

  document.querySelectorAll('[data-save-section]').forEach((button) => {
    button.addEventListener('click', () => saveSection(button.dataset.saveSection, button));
  });

  document.getElementById('addTechButton').addEventListener('click', async () => {
    if (!await confirmAddition('a new technology')) return;
    state.tech_stack.unshift('');
    markDirty('tech_stack', 'add');
    renderTechStack();
    document.querySelector('#techStackList input')?.focus();
  });

  document.querySelectorAll('[data-open-add-dialog]').forEach((button) => {
    button.addEventListener('click', () => openAddDialog(button.dataset.openAddDialog));
  });

  document.getElementById('entryGroupSelect').addEventListener('change', toggleNewGroupField);
  document.getElementById('closeEntryDialog').addEventListener('click', closeAddDialog);
  document.getElementById('cancelEntryDialog').addEventListener('click', closeAddDialog);
  document.getElementById('addEntryDialog').addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeAddDialog();
  });
  document.getElementById('addEntryForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!activeDialogSection) return;
    const select = document.getElementById('entryGroupSelect');
    const newGroup = document.getElementById('entryNewGroup');
    const group = (select.value === '__new__' ? newGroup.value : select.value).trim();
    if (!group) {
      document.getElementById('entryDialogError').textContent = 'Enter a group name before adding the record.';
      newGroup.focus();
      return;
    }
    state[activeDialogSection].unshift({
      title: '',
      group,
      description: '',
      is_public: true,
      view_type: 'none',
      view_target: '',
      link_type: 'none',
      link_target: '',
      techStack: [],
    });
    const section = activeDialogSection;
    activePortfolioGroup[section] = group;
    markDirty(section, 'add');
    renderPortfolioSection(section);
    closeAddDialog();
    window.requestAnimationFrame(() => {
      document.querySelector(`#${section} .record-card`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.querySelector(`#${section} .record-card input`)?.focus({ preventScroll: true });
    });
  });

  document.getElementById('addAchievementButton').addEventListener('click', async () => {
    if (!await confirmAddition('a new achievement')) return;
    setExperienceTab('achievements');
    state.industry_experiences.keyAchievements.unshift({ title: '', summary: '' });
    markDirty('industry_experiences', 'add');
    renderAchievements();
    document.querySelector('#achievementsList input')?.focus();
  });

  document.getElementById('addRoleButton').addEventListener('click', async () => {
    if (!await confirmAddition('a new career role')) return;
    setExperienceTab('roles');
    state.industry_experiences.roles.unshift({ from: '', to: '', role: '', scope: '', skills: [], current: false });
    markDirty('industry_experiences', 'add');
    renderRoles();
    document.querySelector('#rolesList input')?.focus();
  });

  window.addEventListener('beforeunload', (event) => {
    if (!dirtySections.size) return;
    event.preventDefault();
    event.returnValue = '';
  });

  document.querySelectorAll('[data-experience-tab]').forEach((button) => {
    button.addEventListener('click', () => setExperienceTab(button.dataset.experienceTab));
  });

  renderTechStack();
  renderPortfolioSection('projects');
  renderPortfolioSection('milestones');
  renderAchievements();
  renderRoles();
  setExperienceTab(activeExperienceTab);
  renderVisitorAnalytics();
  updateOverview();
})();
