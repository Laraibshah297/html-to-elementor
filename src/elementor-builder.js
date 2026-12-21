/**
 * Converts a style-resolved HTML DOM tree into an Elementor 3.x Flexbox Container JSON template.
 */

import crypto from 'node:crypto';
import {
  getTrimmedText,
  getInnerHtml,
  serializeNode,
  getClasses,
} from './html-parser.js';

const SKIP_TAGS = new Set([
  'script', 'style', 'meta', 'link', 'title', 'noscript', 'template', 'head',
]);

const INLINE_TAGS = new Set([
  'span', 'strong', 'b', 'em', 'i', 'u', 'small', 'mark', 'code', 'sub', 'sup', 'br', 'abbr', 'time', 'a',
]);

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const NAMED_COLORS = {
  white: '#ffffff',
  black: '#000000',
  red: '#ff0000',
  blue: '#0000ff',
  green: '#008000',
  gray: '#808080',
  grey: '#808080',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  pink: '#ffc0cb',
  navy: '#000080',
  teal: '#008080',
  silver: '#c0c0c0',
  slate: '#64748b',
};

function createIdGenerator() {
  const used = new Set();
  return () => {
    let id;
    do {
      id = crypto.randomBytes(4).toString('hex').slice(0, 7);
    } while (used.has(id));
    used.add(id);
    return id;
  };
}

export function normalizeColor(val) {
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'inherit' || trimmed === 'initial' || trimmed === 'none') {
    return null;
  }
  if (NAMED_COLORS[trimmed]) return NAMED_COLORS[trimmed];
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed) || /^#[0-9a-f]{8}$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^rgba?\(/i.test(trimmed) || /^hsla?\(/i.test(trimmed)) {
    return val.trim();
  }
  return null;
}

export function parseCssLength(val, { toPx = false } = {}) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim().toLowerCase();
  if (!str || str === 'auto' || str === 'none' || str === 'normal' || str === 'inherit') return null;
  if (str === '0') return { unit: 'px', size: 0 };

  const match = str.match(/^(-?\d+(?:\.\d+)?)(px|%|em|rem|vw|vh)?$/);
  if (!match) return null;

  let size = parseFloat(match[1]);
  let unit = match[2] || 'px';

  if (toPx && unit === 'rem') {
    size = Math.round(size * 16 * 100) / 100;
    unit = 'px';
  }

  return { unit, size };
}

function toSlider(val, { allowUnitless = false, defaultUnit = 'px' } = {}) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (allowUnitless && /^-?\d+(?:\.\d+)?$/.test(str)) {
    return { unit: defaultUnit, size: parseFloat(str), sizes: [] };
  }
  const parsed = parseCssLength(str);
  if (!parsed) return null;
  return { unit: parsed.unit, size: parsed.size, sizes: [] };
}

function buildBoxDimensions(styles, propPrefix) {
  const t = parseCssLength(styles[`${propPrefix}-top`], { toPx: true });
  const r = parseCssLength(styles[`${propPrefix}-right`], { toPx: true });
  const b = parseCssLength(styles[`${propPrefix}-bottom`], { toPx: true });
  const l = parseCssLength(styles[`${propPrefix}-left`], { toPx: true });

  if (!t && !r && !b && !l) return null;

  const unit = (t || r || b || l).unit || 'px';
  const top = t ? String(t.size) : '0';
  const right = r ? String(r.size) : '0';
  const bottom = b ? String(b.size) : '0';
  const left = l ? String(l.size) : '0';
  const isLinked = top === right && right === bottom && bottom === left;

  return { unit, top, right, bottom, left, isLinked };
}

function buildBorderRadiusDimensions(styles) {
  const tl = parseCssLength(styles['border-top-left-radius'], { toPx: true });
  const tr = parseCssLength(styles['border-top-right-radius'], { toPx: true });
  const br = parseCssLength(styles['border-bottom-right-radius'], { toPx: true });
  const bl = parseCssLength(styles['border-bottom-left-radius'], { toPx: true });

  if (!tl && !tr && !br && !bl) return null;

  const unit = (tl || tr || br || bl).unit || 'px';
  const top = tl ? String(tl.size) : '0';
  const right = tr ? String(tr.size) : '0';
  const bottom = br ? String(br.size) : '0';
  const left = bl ? String(bl.size) : '0';
  const isLinked = top === right && right === bottom && bottom === left;

  return { unit, top, right, bottom, left, isLinked };
}

function cleanFontFamily(val) {
  if (!val) return null;
  const first = val.split(',')[0].replace(/['"]/g, '').trim();
  if (!first || ['sans-serif', 'serif', 'monospace', 'system-ui', '-apple-system', 'inherit'].includes(first.toLowerCase())) {
    return null;
  }
  return first;
}

function normalizeFontWeight(val) {
  if (!val) return null;
  const v = String(val).trim().toLowerCase();
  if (v === 'bold') return '700';
  if (v === 'normal') return '400';
  if (/^[1-9]00$/.test(v)) return v;
  return null;
}

function buildTypographySettings(styles, prefix = 'typography') {
  const out = {};
  let hasAny = false;

  const fontFamily = cleanFontFamily(styles['font-family']);
  if (fontFamily) {
    out[`${prefix}_font_family`] = fontFamily;
    hasAny = true;
  }

  const fontSize = toSlider(styles['font-size']);
  if (fontSize) {
    out[`${prefix}_font_size`] = fontSize;
    hasAny = true;
  }

  const fontWeight = normalizeFontWeight(styles['font-weight']);
  if (fontWeight) {
    out[`${prefix}_font_weight`] = fontWeight;
    hasAny = true;
  }

  const lineHeight = toSlider(styles['line-height'], { allowUnitless: true, defaultUnit: 'em' });
  if (lineHeight) {
    out[`${prefix}_line_height`] = lineHeight;
    hasAny = true;
  }

  const letterSpacing = toSlider(styles['letter-spacing']);
  if (letterSpacing) {
    out[`${prefix}_letter_spacing`] = letterSpacing;
    hasAny = true;
  }

  const transform = (styles['text-transform'] || '').toLowerCase();
  if (['uppercase', 'lowercase', 'capitalize', 'none'].includes(transform)) {
    out[`${prefix}_text_transform`] = transform;
    hasAny = true;
  }

  if (hasAny) {
    out[`${prefix}_typography`] = 'custom';
  }

  return out;
}

function parseLinearGradient(val) {
  if (!val || !/linear-gradient\(/i.test(val)) return null;
  const innerMatch = val.match(/linear-gradient\(([\s\S]+)\)/i);
  if (!innerMatch) return null;

  const inner = innerMatch[1];
  const angleMatch = inner.match(/(-?\d+(?:\.\d+)?)deg/i);
  let angle = angleMatch ? parseFloat(angleMatch[1]) : 180;
  if (/to\s+right/i.test(inner)) angle = 90;
  else if (/to\s+left/i.test(inner)) angle = 270;
  else if (/to\s+top/i.test(inner)) angle = 0;
  else if (/to\s+bottom\s+right/i.test(inner)) angle = 135;

  const colors = inner.match(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))/g) || [];
  if (colors.length < 2) return null;

  return {
    colorA: normalizeColor(colors[0]) || colors[0],
    colorB: normalizeColor(colors[colors.length - 1]) || colors[colors.length - 1],
    angle,
  };
}

function buildBackgroundSettings(styles) {
  const out = {};
  const bgImg = styles['background-image'] || '';
  const bgColor = normalizeColor(styles['background-color']);

  const grad = parseLinearGradient(bgImg);
  if (grad) {
    out.background_background = 'gradient';
    out.background_color = grad.colorA;
    out.background_color_b = grad.colorB;
    out.background_gradient_type = 'linear';
    out.background_gradient_angle = { unit: 'deg', size: grad.angle, sizes: [] };
    return out;
  }

  const urlMatch = bgImg.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
  if (urlMatch) {
    out.background_background = 'classic';
    out.background_image = { url: urlMatch[1], id: '' };
    out.background_position = styles['background-position'] || 'center center';
    out.background_size = styles['background-size'] || 'cover';
    out.background_repeat = styles['background-repeat'] || 'no-repeat';
    if (bgColor) out.background_color = bgColor;
    return out;
  }

  if (bgColor) {
    out.background_background = 'classic';
    out.background_color = bgColor;
  }

  return out;
}

function buildBorderAndShadowSettings(styles, { prefix = '' } = {}) {
  const out = {};

  const borderStyle = (styles['border-style'] || '').toLowerCase();
  if (['solid', 'dashed', 'dotted', 'double'].includes(borderStyle)) {
    out[`${prefix}border_border`] = borderStyle;
    const bw = parseCssLength(styles['border-width'] || '1px', { toPx: true });
    if (bw) {
      const s = String(bw.size);
      out[`${prefix}border_width`] = {
        unit: bw.unit,
        top: s,
        right: s,
        bottom: s,
        left: s,
        isLinked: true,
      };
    }
    const bc = normalizeColor(styles['border-color']);
    if (bc) out[`${prefix}border_color`] = bc;
  }

  const radius = buildBorderRadiusDimensions(styles);
  if (radius) {
    out[`${prefix}border_radius`] = radius;
  }

  const shadow = styles['box-shadow'];
  if (shadow && shadow !== 'none') {
    const colorMatch = shadow.match(/(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8})/);
    const nums = shadow.replace(/(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8})/, '').match(/-?\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) {
      out[`${prefix}box_shadow_box_shadow_type`] = 'yes';
      out[`${prefix}box_shadow_box_shadow`] = {
        horizontal: parseFloat(nums[0]) || 0,
        vertical: parseFloat(nums[1]) || 0,
        blur: parseFloat(nums[2]) || 10,
        spread: parseFloat(nums[3]) || 0,
        color: colorMatch ? colorMatch[1] : 'rgba(0,0,0,0.15)',
      };
    }
  }

  return out;
}

function mapTextAlign(val) {
  const a = (val || '').toLowerCase();
  if (['left', 'center', 'right', 'justify'].includes(a)) return a;
  return null;
}

function parseGridColumnCount(gridTemplateCols) {
  if (!gridTemplateCols) return 0;
  const repeatMatch = gridTemplateCols.match(/repeat\(\s*(\d+)\s*,/i);
  if (repeatMatch) return parseInt(repeatMatch[1], 10);
  const autoFitMatch = gridTemplateCols.match(/repeat\(\s*auto-(?:fit|fill)/i);
  if (autoFitMatch) return 3;
  const tracks = gridTemplateCols.trim().split(/\s+/).filter(Boolean);
  return tracks.length > 1 ? tracks.length : 0;
}

function isButtonLikeLink(node) {
  if (node.tag === 'button') return true;
  if (node.tag !== 'a') return false;

  const classes = getClasses(node).join(' ').toLowerCase();
  if (/\b(btn|button|cta)\b/.test(classes)) return true;

  const own = node.ownStyles?.desktop || {};
  if (normalizeColor(own['background-color'])) return true;
  if (own['background-image'] && /gradient/i.test(own['background-image'])) return true;
  if (own['border-style'] && own['border-style'] !== 'none') return true;
  if (own['padding-left'] && own['padding-top']) return true;

  return false;
}

function isOnlyInlineContent(node) {
  const children = (node.children || []).filter(
    (c) => c.type === 'element' || (c.type === 'text' && c.value.trim() !== '')
  );
  if (children.length === 0) return true;

  for (const child of children) {
    if (child.type === 'text') continue;
    if (!INLINE_TAGS.has(child.tag)) return false;
    if (child.tag === 'a' && isButtonLikeLink(child)) return false;
    if (!isOnlyInlineContent(child)) return false;
  }
  return true;
}

function isSimpleList(node) {
  const items = (node.children || []).filter((c) => c.type === 'element' && c.tag === 'li');
  if (items.length === 0) return false;
  return items.every((li) => isOnlyInlineContent(li));
}

function hasVisualContainerStyles(own) {
  return Boolean(
    normalizeColor(own['background-color']) ||
    own['background-image'] ||
    (own['border-style'] && own['border-style'] !== 'none') ||
    own['box-shadow'] ||
    own['padding-top'] || own['padding-bottom'] || own['padding-left'] || own['padding-right'] ||
    own['max-width'] ||
    own['display'] === 'flex' ||
    own['display'] === 'grid'
  );
}

export function buildElementorTemplate(bodyNode, options = {}) {
  const {
    title = 'Imported HTML Page',
    type = 'page',
  } = options;

  const nextId = createIdGenerator();

  function buildHeadingWidget(node) {
    const styles = node.styles?.desktop || {};
    const own = node.ownStyles?.desktop || {};
    const settings = {
      title: getTrimmedText(node),
      header_size: node.tag,
    };

    const align = mapTextAlign(styles['text-align']);
    if (align) settings.align = align;

    const color = normalizeColor(styles.color);
    if (color) settings.title_color = color;

    Object.assign(settings, buildTypographySettings(styles, 'typography'));

    const mobileSize = toSlider(node.styles?.mobile?.['font-size']);
    if (mobileSize) settings.typography_font_size_mobile = mobileSize;
    const tabletSize = toSlider(node.styles?.tablet?.['font-size']);
    if (tabletSize) settings.typography_font_size_tablet = tabletSize;

    const margin = buildBoxDimensions(own, 'margin');
    if (margin) settings._margin = margin;
    const padding = buildBoxDimensions(own, 'padding');
    if (padding) settings._padding = padding;

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'heading',
      settings,
      elements: [],
    };
  }

  function buildTextWidget(node) {
    const styles = node.styles?.desktop || {};
    const own = node.ownStyles?.desktop || {};
    const innerHtml = getInnerHtml(node);
    const editorHtml = node.tag === 'p' ? `<p>${innerHtml}</p>` : innerHtml;

    const settings = {
      editor: editorHtml,
    };

    const align = mapTextAlign(styles['text-align']);
    if (align) settings.align = align;

    const color = normalizeColor(styles.color);
    if (color) settings.text_color = color;

    Object.assign(settings, buildTypographySettings(styles, 'typography'));

    const margin = buildBoxDimensions(own, 'margin');
    if (margin) settings._margin = margin;
    const padding = buildBoxDimensions(own, 'padding');
    if (padding) settings._padding = padding;

    const maxWidth = toSlider(own['max-width']);
    if (maxWidth) {
      settings._element_width = 'initial';
      settings._element_custom_width = maxWidth;
    }

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'text-editor',
      settings,
      elements: [],
    };
  }

  function buildButtonWidget(node) {
    const styles = node.styles?.desktop || {};
    const own = node.ownStyles?.desktop || {};
    const href = node.attrs?.href || '#';
    const isExternal = node.attrs?.target === '_blank';

    const settings = {
      text: getTrimmedText(node) || 'Click Here',
      link: {
        url: href,
        is_external: isExternal,
        nofollow: (node.attrs?.rel || '').includes('nofollow'),
      },
    };

    const align = mapTextAlign(styles['text-align']);
    if (align) settings.align = align;

    const textColor = normalizeColor(styles.color);
    if (textColor) settings.button_text_color = textColor;

    const bgColor = normalizeColor(own['background-color']);
    if (bgColor) {
      settings.background_color = bgColor;
    } else {
      const grad = parseLinearGradient(own['background-image'] || '');
      if (grad) {
        settings.background_background = 'gradient';
        settings.background_color = grad.colorA;
        settings.background_color_b = grad.colorB;
        settings.background_gradient_angle = { unit: 'deg', size: grad.angle, sizes: [] };
      }
    }

    Object.assign(settings, buildTypographySettings(styles, 'typography'));
    Object.assign(settings, buildBorderAndShadowSettings(own));

    const padding = buildBoxDimensions(own, 'padding');
    if (padding) settings.text_padding = padding;
    const margin = buildBoxDimensions(own, 'margin');
    if (margin) settings._margin = margin;

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'button',
      settings,
      elements: [],
    };
  }

  function buildImageWidget(node, linkAttrs = null) {
    const own = node.ownStyles?.desktop || {};
    const src = node.attrs?.src || '';
    const alt = node.attrs?.alt || '';

    const settings = {
      image: {
        url: src,
        id: '',
        alt,
      },
      image_size: 'full',
    };

    const width = toSlider(own.width || own['max-width'] || (node.attrs?.width ? `${node.attrs.width}px` : null));
    if (width) settings.width = width;

    const radius = buildBorderRadiusDimensions(own);
    if (radius) settings.image_border_radius = radius;

    if (linkAttrs?.href) {
      settings.link_to = 'custom';
      settings.link = {
        url: linkAttrs.href,
        is_external: linkAttrs.target === '_blank',
        nofollow: false,
      };
    }

    const margin = buildBoxDimensions(own, 'margin');
    if (margin) settings._margin = margin;

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'image',
      settings,
      elements: [],
    };
  }

  function buildIconListWidget(node) {
    const styles = node.styles?.desktop || {};
    const own = node.ownStyles?.desktop || {};
    const items = (node.children || []).filter((c) => c.type === 'element' && c.tag === 'li');

    const iconList = items.map((li) => {
      const linkChild = (li.children || []).find((c) => c.type === 'element' && c.tag === 'a');
      return {
        _id: nextId(),
        text: getTrimmedText(li),
        selected_icon: {
          value: node.tag === 'ol' ? 'fas fa-circle' : 'fas fa-check',
          library: 'fa-solid',
        },
        link: linkChild?.attrs?.href
          ? { url: linkChild.attrs.href, is_external: linkChild.attrs.target === '_blank', nofollow: false }
          : { url: '', is_external: false, nofollow: false },
      };
    });

    const settings = {
      icon_list: iconList,
      space_between: { unit: 'px', size: 8, sizes: [] },
    };

    const textColor = normalizeColor(styles.color);
    if (textColor) {
      settings.text_color = textColor;
      settings.icon_color = textColor;
    }

    Object.assign(settings, buildTypographySettings(styles, 'icon_typography'));

    const margin = buildBoxDimensions(own, 'margin');
    if (margin) settings._margin = margin;

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'icon-list',
      settings,
      elements: [],
    };
  }

  function buildDividerWidget(node) {
    const own = node.ownStyles?.desktop || {};
    const settings = {
      style: 'solid',
    };

    const color = normalizeColor(own['border-color'] || own['background-color'] || own.color);
    if (color) settings.color = color;

    const weight = toSlider(own['border-width'] || own.height);
    if (weight) settings.weight = weight;

    const width = toSlider(own.width);
    if (width) settings.width = width;

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'divider',
      settings,
      elements: [],
    };
  }

  function buildVideoWidget(node) {
    const src = node.attrs?.src || '';
    const settings = {};

    if (/vimeo\.com/i.test(src)) {
      settings.video_type = 'vimeo';
      settings.vimeo_url = src;
    } else if (/youtube\.com|youtu\.be/i.test(src)) {
      settings.video_type = 'youtube';
      settings.youtube_url = src;
    } else {
      settings.video_type = 'hosted';
      settings.hosted_url = { url: src };
    }

    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'video',
      settings,
      elements: [],
    };
  }

  function buildHtmlFallbackWidget(node) {
    return {
      id: nextId(),
      elType: 'widget',
      widgetType: 'html',
      settings: {
        html: serializeNode(node),
      },
      elements: [],
    };
  }

  function buildContainer(node, isTopLevel) {
    const own = node.ownStyles?.desktop || {};
    const tablet = node.styles?.tablet || {};
    const mobile = node.styles?.mobile || {};

    const settings = {};

    // Width / boxed layout
    const maxWidth = parseCssLength(own['max-width'], { toPx: true });
    if (isTopLevel) {
      if (maxWidth && maxWidth.unit === 'px' && maxWidth.size > 0 && maxWidth.size <= 1600) {
        settings.content_width = 'boxed';
        settings.boxed_width = { unit: 'px', size: maxWidth.size, sizes: [] };
      } else {
        settings.content_width = 'full';
      }
    } else {
      settings.content_width = 'full';
      const w = toSlider(own.width);
      if (w) settings.width = w;
    }

    // Flex / Grid layout mapping
    const display = (own.display || '').toLowerCase();
    const gridCols = display === 'grid' ? parseGridColumnCount(own['grid-template-columns']) : 0;

    if (gridCols > 1) {
      settings.flex_direction = 'row';
      settings.flex_wrap = 'wrap';
      settings.flex_direction_mobile = 'column';
    } else if (display === 'flex' || display === 'inline-flex') {
      const dir = (own['flex-direction'] || 'row').toLowerCase();
      settings.flex_direction = ['row', 'column', 'row-reverse', 'column-reverse'].includes(dir) ? dir : 'row';
      if (dir === 'row' || dir === 'row-reverse') {
        settings.flex_direction_mobile = (mobile['flex-direction'] || 'column').toLowerCase();
      }
      if (own['flex-wrap']) {
        settings.flex_wrap = own['flex-wrap'];
      }
    } else {
      settings.flex_direction = 'column';
    }

    if (own['justify-content']) {
      settings.flex_justify_content = own['justify-content'];
    }
    if (own['align-items']) {
      settings.flex_align_items = own['align-items'];
    } else if ((own['text-align'] || '').toLowerCase() === 'center' && settings.flex_direction === 'column') {
      settings.flex_align_items = 'center';
    }

    // Gap
    const gapVal = parseCssLength(own.gap || own['row-gap'] || own['column-gap'], { toPx: true });
    if (gapVal) {
      const colGap = parseCssLength(own['column-gap'], { toPx: true }) || gapVal;
      const rowGap = parseCssLength(own['row-gap'], { toPx: true }) || gapVal;
      settings.flex_gap = {
        column: String(colGap.size),
        row: String(rowGap.size),
        isLinked: colGap.size === rowGap.size,
        unit: gapVal.unit,
        size: gapVal.size,
      };
    }

    // Min height
    const minH = toSlider(own['min-height']);
    if (minH) settings.min_height = minH;

    // Background, border, shadow, spacing
    Object.assign(settings, buildBackgroundSettings(own));
    Object.assign(settings, buildBorderAndShadowSettings(own));

    const padding = buildBoxDimensions(own, 'padding');
    if (padding) settings.padding = padding;
    const margin = buildBoxDimensions(own, 'margin');
    if (margin) settings.margin = margin;

    const tabletPadding = buildBoxDimensions(tablet, 'padding');
    if (tabletPadding) settings.padding_tablet = tabletPadding;
    const mobilePadding = buildBoxDimensions(mobile, 'padding');
    if (mobilePadding) settings.padding_mobile = mobilePadding;

    // Convert children
    const elements = [];
    for (const child of node.children || []) {
      const converted = convertNode(child, false);
      if (Array.isArray(converted)) {
        elements.push(...converted);
      } else if (converted) {
        elements.push(converted);
      }
    }

    // If this was a CSS grid, apply responsive percentage widths to direct child containers
    if (gridCols > 1 && elements.length > 0) {
      const gapPx = gapVal ? gapVal.size : 20;
      const pctDesktop = Math.floor((100 / gridCols) * 10) / 10 - (gapPx > 0 ? 1.5 : 0);
      const pctTablet = gridCols >= 3 ? 48 : pctDesktop;

      for (const el of elements) {
        if (el.elType === 'container') {
          el.settings.width = el.settings.width || { unit: '%', size: Math.max(15, Number(pctDesktop.toFixed(1))), sizes: [] };
          el.settings.width_tablet = { unit: '%', size: pctTablet, sizes: [] };
          el.settings.width_mobile = { unit: '%', size: 100, sizes: [] };
        }
      }
    }

    // Flatten redundant single-child unstyled wrapper containers (except top-level)
    if (!isTopLevel && elements.length === 1 && !hasVisualContainerStyles(own)) {
      return elements[0];
    }

    return {
      id: nextId(),
      elType: 'container',
      isInner: !isTopLevel,
      settings,
      elements,
    };
  }

  function convertNode(node, isTopLevel = false) {
    if (!node) return null;

    if (node.type === 'text') {
      const trimmed = node.value.replace(/\s+/g, ' ').trim();
      if (!trimmed) return null;
      return {
        id: nextId(),
        elType: 'widget',
        widgetType: 'text-editor',
        settings: { editor: `<p>${trimmed}</p>` },
        elements: [],
      };
    }

    if (node.type !== 'element') return null;
    if (SKIP_TAGS.has(node.tag)) return null;

    const own = node.ownStyles?.desktop || {};
    if ((own.display || '').toLowerCase() === 'none') return null;

    // Headings
    if (HEADING_TAGS.has(node.tag)) {
      return buildHeadingWidget(node);
    }

    // Images
    if (node.tag === 'img') {
      return buildImageWidget(node);
    }

    // Linked image <a><img ...></a>
    if (node.tag === 'a') {
      const elemChildren = (node.children || []).filter((c) => c.type === 'element');
      if (elemChildren.length === 1 && elemChildren[0].tag === 'img' && getTrimmedText(node) === '') {
        return buildImageWidget(elemChildren[0], node.attrs);
      }
      if (isButtonLikeLink(node)) {
        return buildButtonWidget(node);
      }
      return buildTextWidget(node);
    }

    // Buttons
    if (node.tag === 'button') {
      return buildButtonWidget(node);
    }

    // Dividers
    if (node.tag === 'hr') {
      return buildDividerWidget(node);
    }

    // Video / Iframe
    if (node.tag === 'video' || node.tag === 'iframe') {
      return buildVideoWidget(node);
    }

    // Preserved raw HTML widgets (SVG, forms, tables, canvas)
    if (['svg', 'form', 'table', 'canvas'].includes(node.tag)) {
      return buildHtmlFallbackWidget(node);
    }

    // Lists
    if (node.tag === 'ul' || node.tag === 'ol') {
      if (isSimpleList(node)) {
        return buildIconListWidget(node);
      }
      return buildContainer(node, isTopLevel);
    }

    // Paragraphs & blockquotes
    if (node.tag === 'p' || node.tag === 'blockquote') {
      if (!getTrimmedText(node) && (node.children || []).every((c) => c.type === 'text')) {
        return null;
      }
      return buildTextWidget(node);
    }

    // Inline-only leaf div/span/label with text (no layout/block children)
    if (['div', 'span', 'label', 'small', 'strong', 'em'].includes(node.tag) && !isTopLevel) {
      const hasText = getTrimmedText(node) !== '';
      const hasElemChildren = (node.children || []).some((c) => c.type === 'element');
      if (hasText && isOnlyInlineContent(node) && (!hasVisualContainerStyles(own) || !hasElemChildren)) {
        return buildTextWidget(node);
      }
    }

    // Structural / layout containers
    const container = buildContainer(node, isTopLevel);
    if (container && container.elType === 'container' && container.elements.length === 0 && !hasVisualContainerStyles(own)) {
      return null;
    }
    return container;
  }

  // Build top-level sections from body's children
  const content = [];
  const bodyChildren = (bodyNode.children || []).filter(
    (c) => (c.type === 'element' && !SKIP_TAGS.has(c.tag)) || (c.type === 'text' && c.value.trim() !== '')
  );

  // If body has a single <main> or wrapper without sibling sections, unwrap to its sections for cleaner editing
  let topNodes = bodyChildren;
  if (
    bodyChildren.length === 1 &&
    bodyChildren[0].type === 'element' &&
    ['main', 'div'].includes(bodyChildren[0].tag) &&
    !hasVisualContainerStyles(bodyChildren[0].ownStyles?.desktop || {})
  ) {
    const inner = (bodyChildren[0].children || []).filter(
      (c) => (c.type === 'element' && !SKIP_TAGS.has(c.tag)) || (c.type === 'text' && c.value.trim() !== '')
    );
    if (inner.length > 0) topNodes = inner;
  }

  // Apply body background to top-level wrapper if needed
  const bodyBg = buildBackgroundSettings(bodyNode.ownStyles?.desktop || {});

  for (const node of topNodes) {
    const built = convertNode(node, true);
    if (!built) continue;

    if (built.elType === 'container') {
      built.isInner = false;
      if (!built.settings.background_background && bodyBg.background_background) {
        Object.assign(built.settings, bodyBg);
      }
      content.push(built);
    } else {
      // Wrap stray top-level widgets inside a top-level container
      content.push({
        id: nextId(),
        elType: 'container',
        isInner: false,
        settings: {
          content_width: 'boxed',
          flex_direction: 'column',
          ...bodyBg,
        },
        elements: [built],
      });
    }
  }

  const pageSettings =
    type === 'page'
      ? {
          hide_title: 'yes',
          template: 'elementor_canvas',
        }
      : [];

  return {
    title,
    type,
    version: '0.4',
    page_settings: pageSettings,
    content,
  };
}
