import { sendEmailNotification } from './emailService.js'

const DEFAULT_APP_URL = 'https://korker.edu.pl'
const MAX_PREVIEW_LENGTH = 100

function getAppUrl() {
  const configured = import.meta.env?.VITE_APP_URL || import.meta.env?.VITE_PUBLIC_APP_URL
  return (
    typeof configured === 'string' && configured.trim() ? configured.trim() : DEFAULT_APP_URL
  ).replace(/\/+$/, '')
}

const APP_URL = getAppUrl()

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function sanitizeHeader(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
}

/**
 * Truncate by code points, not UTF-16 units, so emoji/surrogate pairs are never
 * split in half.
 */
function truncate(value, maxLength) {
  const chars = Array.from(String(value ?? ''))
  if (chars.length <= maxLength) return chars.join('')
  return chars.slice(0, maxLength).join('') + '...'
}

function appLink(path = '/') {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${APP_URL}${normalized}`
}

const button = (label, path) =>
  `<a href="${escapeHtml(appLink(path))}" style="background:#4a90d9;color:#fff;padding:10px 20px;text-decoration:none;border-radius:4px;display:inline-block;">${escapeHtml(label)}</a>`

const unsubscribeHint = () =>
  `<p style="margin-top:24px;font-size:12px;color:#6b7280;">Jeśli nie chcesz otrzymywać powiadomień email, <a href="${escapeHtml(appLink('/?panel=profile'))}" style="color:#4a90d9;">zmień ustawienia w profilu</a>.</p>`

const wrapper = (content) =>
  `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">${content}${unsubscribeHint()}</div>`

const plainTextFooter = () =>
  `\n\n---\nJeśli nie chcesz otrzymywać powiadomień email, zmień ustawienia w profilu: ${appLink('/?panel=profile')}`

const emailTemplates = {
  newMessage: (senderName, message, conversationUserId) => {
    const safeSender = sanitizeHeader(senderName) || 'Użytkownik Korker'
    const preview = truncate(message, MAX_PREVIEW_LENGTH)
    const conversationPath = conversationUserId
      ? `/?panel=chat&user=${encodeURIComponent(conversationUserId)}`
      : '/?panel=chat'
    return {
      subject: `Nowa wiadomość od ${safeSender} — Korker`,
      html: wrapper(`
        <h2 style="color:#333;">Nowa wiadomość na Korker</h2>
        <p><strong>${escapeHtml(safeSender)}</strong> wysłał(a) Ci wiadomość:</p>
        <div style="background:#f5f5f5;border-left:4px solid #4a90d9;padding:12px;margin:16px 0;border-radius:4px;white-space:pre-wrap;">
          ${escapeHtml(preview)}
        </div>
        <p style="margin-top:20px;">${button('Otwórz Korker', conversationPath)}</p>
      `),
      text:
        [
          'Nowa wiadomość na Korker',
          `${safeSender} wysłał(a) Ci wiadomość:`,
          preview,
          `Otwórz Korker: ${appLink(conversationPath)}`,
        ].join('\n\n') + plainTextFooter(),
    }
  },

  lessonRequest: (studentName, slotStr) => {
    const safeStudent = sanitizeHeader(studentName) || 'Uczeń'
    const safeSlot = sanitizeHeader(slotStr)
    return {
      subject: 'Nowa prośba o lekcję — Korker',
      html: wrapper(`
        <h2 style="color:#333;">Nowa prośba o lekcję</h2>
        <p><strong>${escapeHtml(safeStudent)}</strong> prosi o lekcję.</p>
        ${safeSlot ? `<p><strong>Termin:</strong> ${escapeHtml(safeSlot)}</p>` : ''}
        <p style="margin-top:20px;">${button('Sprawdź w kalendarzu', '/?panel=calendar')}</p>
      `),
      text:
        [
          'Nowa prośba o lekcję',
          `${safeStudent} prosi o lekcję.`,
          safeSlot ? `Termin: ${safeSlot}` : '',
          `Sprawdź kalendarz: ${appLink('/?panel=calendar')}`,
        ]
          .filter(Boolean)
          .join('\n\n') + plainTextFooter(),
    }
  },

  lessonApproved: (tutorName, slotStr) => {
    const safeTutor = sanitizeHeader(tutorName) || 'Korepetytor'
    const safeSlot = sanitizeHeader(slotStr)
    return {
      subject: 'Lekcja zaakceptowana — Korker',
      html: wrapper(`
        <h2 style="color:#4caf50;">Lekcja zaakceptowana</h2>
        <p><strong>${escapeHtml(safeTutor)}</strong> zaakceptował Twoją prośbę o lekcję.</p>
        ${safeSlot ? `<p><strong>Termin:</strong> ${escapeHtml(safeSlot)}</p>` : ''}
        <p style="margin-top:20px;">${button('Zobacz w kalendarzu', '/?panel=calendar')}</p>
      `),
      text:
        [
          'Lekcja zaakceptowana',
          `${safeTutor} zaakceptował Twoją prośbę o lekcję.`,
          safeSlot ? `Termin: ${safeSlot}` : '',
          `Zobacz kalendarz: ${appLink('/?panel=calendar')}`,
        ]
          .filter(Boolean)
          .join('\n\n') + plainTextFooter(),
    }
  },

  lessonRejected: (tutorName) => {
    const safeTutor = sanitizeHeader(tutorName) || 'Korepetytor'
    return {
      subject: 'Lekcja odrzucona — Korker',
      html: wrapper(`
        <h2 style="color:#f44336;">Lekcja odrzucona</h2>
        <p><strong>${escapeHtml(safeTutor)}</strong> odrzucił Twoją prośbę o lekcję.</p>
        <p style="margin-top:20px;">${button('Sprawdź w kalendarzu', '/?panel=calendar')}</p>
      `),
      text:
        [
          'Lekcja odrzucona',
          `${safeTutor} odrzucił Twoją prośbę o lekcję.`,
          `Sprawdź kalendarz: ${appLink('/?panel=calendar')}`,
        ].join('\n\n') + plainTextFooter(),
    }
  },

  lessonCancelled: (cancellerName) => {
    const safeCanceller = sanitizeHeader(cancellerName) || 'Użytkownik'
    return {
      subject: 'Lekcja anulowana — Korker',
      html: wrapper(`
        <h2 style="color:#f44336;">Lekcja anulowana</h2>
        <p><strong>${escapeHtml(safeCanceller)}</strong> anulował(a) lekcję.</p>
        <p style="margin-top:20px;">${button('Sprawdź w kalendarzu', '/?panel=calendar')}</p>
      `),
      text:
        [
          'Lekcja anulowana',
          `${safeCanceller} anulował(a) lekcję.`,
          `Sprawdź kalendarz: ${appLink('/?panel=calendar')}`,
        ].join('\n\n') + plainTextFooter(),
    }
  },
}

export function notifyNewMessage(to, senderName, message, conversationUserId = null) {
  const { subject, html, text } = emailTemplates.newMessage(senderName, message, conversationUserId)
  return sendEmailNotification(to, subject, html, text)
}

export function notifyLessonRequest(to, studentName, slotStr) {
  const { subject, html, text } = emailTemplates.lessonRequest(studentName, slotStr)
  return sendEmailNotification(to, subject, html, text)
}

export function notifyLessonApproved(to, tutorName, slotStr) {
  const { subject, html, text } = emailTemplates.lessonApproved(tutorName, slotStr)
  return sendEmailNotification(to, subject, html, text)
}

export function notifyLessonRejected(to, tutorName) {
  const { subject, html, text } = emailTemplates.lessonRejected(tutorName)
  return sendEmailNotification(to, subject, html, text)
}

export function notifyLessonCancelled(to, cancellerName) {
  const { subject, html, text } = emailTemplates.lessonCancelled(cancellerName)
  return sendEmailNotification(to, subject, html, text)
}
