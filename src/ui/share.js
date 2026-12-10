// Copy and share links.
import { t } from '../core/i18n.js';
import { toast } from './toast.js';

export async function copyText(text, message = t('share.copied')) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
    return true;
  } catch {
    window.prompt(t('share.manual'), text);
    return false;
  }
}

export async function shareLink(url, title) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ url, title });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  await copyText(url);
}

export function reportHref(url, subjectName = '') {
  const subject = `Atlistory: ${t('report.subject')}${subjectName ? ` - ${subjectName}` : ''}`;
  const body = `${t('report.page')}: ${url}\n\n${t('report.body')}\n`;
  return `mailto:info@websalia.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
