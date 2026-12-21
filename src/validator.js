/**
 * Validates generated Elementor JSON templates to ensure clean import into WordPress Elementor.
 */

const VALID_EL_TYPES = new Set(['container', 'section', 'column', 'widget']);

export function validateElementorJson(template) {
  const errors = [];
  const stats = {
    containers: 0,
    widgets: 0,
    widgetTypes: {},
  };

  if (!template || typeof template !== 'object') {
    return { valid: false, errors: ['Template must be a JSON object'], stats };
  }

  if (typeof template.title !== 'string' || !template.title.trim()) {
    errors.push('Missing or empty top-level "title"');
  }
  if (!['page', 'section', 'container'].includes(template.type)) {
    errors.push(`Invalid top-level "type": ${template.type}`);
  }
  if (template.version !== '0.4') {
    errors.push(`Expected template "version" to be "0.4", got "${template.version}"`);
  }
  if (!Array.isArray(template.content) || template.content.length === 0) {
    errors.push('Template "content" must be a non-empty array');
  }

  const seenIds = new Set();

  function visit(el, depth) {
    if (!el || typeof el !== 'object') {
      errors.push(`Non-object element at depth ${depth}`);
      return;
    }

    if (typeof el.id !== 'string' || !/^[a-f0-9]{7,8}$/i.test(el.id)) {
      errors.push(`Invalid element id "${el.id}" at depth ${depth}`);
    } else if (seenIds.has(el.id)) {
      errors.push(`Duplicate element id "${el.id}"`);
    } else {
      seenIds.add(el.id);
    }

    if (!VALID_EL_TYPES.has(el.elType)) {
      errors.push(`Invalid elType "${el.elType}" on element "${el.id}"`);
    }

    if (depth === 0 && el.elType !== 'container' && el.elType !== 'section') {
      errors.push(`Top-level element "${el.id}" must be a container or section, got "${el.elType}"`);
    }

    if (el.elType === 'container') {
      stats.containers++;
      if (depth === 0 && el.isInner === true) {
        errors.push(`Top-level container "${el.id}" must have isInner: false`);
      }
    }

    if (el.elType === 'widget') {
      stats.widgets++;
      if (typeof el.widgetType !== 'string' || !el.widgetType) {
        errors.push(`Widget "${el.id}" is missing widgetType`);
      } else {
        stats.widgetTypes[el.widgetType] = (stats.widgetTypes[el.widgetType] || 0) + 1;
      }
    }

    if (typeof el.settings !== 'object' || el.settings === null || Array.isArray(el.settings)) {
      errors.push(`Element "${el.id}" must have a settings object`);
    }

    if (!Array.isArray(el.elements)) {
      errors.push(`Element "${el.id}" must have an elements array`);
    } else {
      for (const child of el.elements) {
        visit(child, depth + 1);
      }
    }
  }

  if (Array.isArray(template.content)) {
    for (const top of template.content) {
      visit(top, 0);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stats,
  };
}
