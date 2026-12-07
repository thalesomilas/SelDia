// Pure HTML-escaping helpers shared by the preview plugin and host modules.
export function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, '&quot;');
}
