import { supabase } from '@/lib/supabase.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_SUBJECT_LENGTH = 200
const MAX_HTML_LENGTH = 200_000
const MAX_TEXT_LENGTH = 100_000
const REQUEST_TIMEOUT_MS = 10_000
const MAX_ATTEMPTS = 2
const RETRY_DELAY_MS = 400

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function withTimeout(promise, timeoutMs) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error('Email request timed out')
      error.name = 'TimeoutError'
      reject(error)
    }, timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

function validatePayload(to, subject, html, text) {
  const recipient = typeof to === 'string' ? to.trim() : ''
  if (!EMAIL_RE.test(recipient)) return { error: 'invalid_recipient', status: 400 }

  const safeSubject = typeof subject === 'string' ? subject.trim() : ''
  if (!safeSubject || safeSubject.length > MAX_SUBJECT_LENGTH) {
    return { error: 'invalid_subject', status: 400 }
  }

  if (typeof html !== 'string' || !html.trim() || html.length > MAX_HTML_LENGTH) {
    return { error: 'invalid_body', status: 400 }
  }
  if (text != null && (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH)) {
    return { error: 'invalid_text', status: 400 }
  }

  return {
    value: {
      to: recipient,
      subject: safeSubject,
      html,
      ...(typeof text === 'string' ? { text } : {}),
    },
  }
}

function getStatusFromError(error) {
  return (
    error?.status ??
    error?.context?.status ??
    error?.statusCode ??
    (error?.name === 'TimeoutError' ? 408 : null)
  )
}

/**
 * Send a transactional email through the `send-email` Edge Function.
 *
 * Returns `{ ok, status, error?, attempts }` instead of throwing so fire-and-
 * forget callers (chat notifications) cannot create unhandled rejections.
 * Never logs the recipient or message body.
 */
export async function sendEmailNotification(to, subject, html, text = '') {
  const validated = validatePayload(to, subject, html, text)
  if (validated.error) {
    return { ok: false, status: validated.status, error: validated.error, attempts: 0 }
  }

  let lastStatus = null
  let lastError = 'send_failed'

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await withTimeout(
        supabase.functions.invoke('send-email', { body: validated.value }),
        REQUEST_TIMEOUT_MS,
      )
      const { data, error } = response || {}

      if (error) {
        lastStatus = getStatusFromError(error)
        lastError = error.code || 'invoke_error'
      } else if (data && data.error) {
        lastStatus = data.status || 502
        lastError = data.error
      } else {
        return { ok: true, status: data?.status || 200, attempts: attempt }
      }
    } catch (error) {
      lastStatus = getStatusFromError(error)
      lastError = error?.name === 'TimeoutError' ? 'timeout' : 'network_error'
    }

    if (attempt < MAX_ATTEMPTS) await delay(RETRY_DELAY_MS * attempt)
  }

  // Log only non-PII metadata.
  console.warn('[email] Notification delivery failed', {
    status: lastStatus,
    error: lastError,
  })
  return {
    ok: false,
    status: lastStatus,
    error: lastError,
    attempts: MAX_ATTEMPTS,
  }
}
