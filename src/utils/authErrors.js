const FALLBACK_MESSAGE = 'Wystąpił błąd. Spróbuj ponownie później.'

const codeMap = {
  invalid_credentials: 'Nieprawidłowy adres email lub hasło',
  email_not_confirmed: 'Adres email nie został potwierdzony',
  user_banned: 'Użytkownik został zablokowany',
  user_not_found: 'Nie znaleziono użytkownika',

  user_already_exists: 'Użytkownik już istnieje',
  email_exists: 'Użytkownik z tym adresem email już istnieje',
  signup_disabled: 'Rejestracja jest obecnie wyłączona',
  email_provider_disabled: 'Rejestracja przy użyciu adresu email jest wyłączona',

  provider_disabled: 'Ta metoda logowania jest obecnie wyłączona',
  provider_email_needs_verification: 'Potwierdź adres email, aby kontynuować',
  identity_not_found: 'Nie znaleziono tożsamości użytkownika',
  identity_already_exists: 'Ta metoda logowania jest już powiązana z kontem',

  email_address_invalid: 'Nieprawidłowy adres email',
  email_address_not_authorized: 'Ten adres email nie jest autoryzowany',

  weak_password: 'Hasło jest zbyt słabe',
  same_password: 'Nowe hasło musi różnić się od obecnego',

  otp_expired: 'Kod lub link wygasł',
  reauthentication_needed: 'Zaloguj się ponownie, aby wykonać tę operację',
  reauthentication_not_valid: 'Kod potwierdzający jest nieprawidłowy',

  refresh_token_not_found: 'Sesja wygasła. Zaloguj się ponownie.',
  refresh_token_already_used: 'Sesja wygasła. Zaloguj się ponownie.',
  session_expired: 'Sesja wygasła. Zaloguj się ponownie.',
  session_not_found: 'Nie znaleziono sesji.',
  bad_jwt: 'Nieprawidłowa sesja.',

  over_request_rate_limit: 'Zbyt wiele prób. Spróbuj ponownie później.',
  over_email_send_rate_limit: 'Przekroczono limit wysyłania wiadomości email.',
  over_sms_send_rate_limit: 'Przekroczono limit wysyłania wiadomości SMS.',

  request_timeout: 'Przekroczono czas oczekiwania.',
  validation_failed: 'Wprowadzone dane są nieprawidłowe.',
  bad_json: 'Nieprawidłowe dane żądania.',
  unexpected_failure: 'Wystąpił nieoczekiwany błąd.',

  // Errors raised by the app's own services.
  nickname_taken: 'Ten pseudonim jest już zajęty',
  nickname_invalid: 'Pseudonim jest nieprawidłowy',
  age_invalid: 'Wiek jest nieprawidłowy',
  gender_invalid: 'Wybierz prawidłową płeć',
  account_type_invalid: 'Wybierz prawidłowy typ konta',
  picture_invalid: 'Adres zdjęcia profilowego jest nieprawidłowy',
  offer_invalid: 'Oferta korepetytorska jest nieprawidłowa',
  profile_validation: 'Wprowadzone dane profilu są nieprawidłowe.',
}

const statusMap = {
  401: 'Nieprawidłowe dane logowania.',
  403: 'Brak uprawnień do tej operacji.',
  404: 'Nie znaleziono wskazanego zasobu.',
  408: 'Przekroczono czas oczekiwania.',
  409: 'Operacja jest już w toku lub dane już istnieją.',
  422: 'Wprowadzone dane są nieprawidłowe.',
  429: 'Zbyt wiele prób. Spróbuj ponownie później.',
}

const messageMap = {
  'Invalid login credentials': 'Nieprawidłowy adres email lub hasło',
  'Email not confirmed': 'Adres email nie został potwierdzony',
  'User already registered': 'Użytkownik z tym adresem email już istnieje',
  'User is banned': 'Użytkownik został zablokowany',
  'User not found': 'Nie znaleziono użytkownika',
  'Signup is disabled': 'Rejestracja jest obecnie wyłączona',

  'Password should be at least 6 characters': 'Hasło musi mieć co najmniej 6 znaków',

  'Token has expired or is invalid': 'Link lub kod wygasł albo jest nieprawidłowy',
  'Email link is invalid or has expired': 'Link wygasł lub jest nieprawidłowy',
  'Otp expired': 'Kod wygasł',
  'Invalid OTP': 'Nieprawidłowy kod',

  'Refresh Token Not Found': 'Sesja wygasła. Zaloguj się ponownie.',
  'Invalid Refresh Token': 'Sesja wygasła. Zaloguj się ponownie.',
  'Session not found': 'Nie znaleziono sesji.',

  'Failed to fetch': 'Błąd połączenia z internetem.',
  'Network request failed': 'Błąd połączenia z internetem.',
  Timeout: 'Przekroczono czas oczekiwania.',
  AbortError: 'Przekroczono czas oczekiwania.',
}

const partialRules = [
  {
    match: /invalid login credentials/i,
    text: 'Nieprawidłowy adres email lub hasło',
  },
  {
    match: /email.*not.*confirmed/i,
    text: 'Adres email nie został potwierdzony',
  },
  {
    match: /already.*registered|already.*exists/i,
    text: 'Użytkownik z tym adresem email już istnieje',
  },
  {
    match: /user.*ban/i,
    text: 'Użytkownik został zablokowany',
  },
  {
    match: /user.*not.*found/i,
    text: 'Nie znaleziono użytkownika',
  },
  {
    match: /invalid.*email|email.*invalid/i,
    text: 'Nieprawidłowy adres email',
  },
  {
    match: /password.*at least|password.*6/i,
    text: 'Hasło musi mieć co najmniej 6 znaków',
  },
  {
    match: /weak.*password/i,
    text: 'Hasło jest zbyt słabe',
  },
  {
    match: /(otp|token|email link).*(expired|invalid)/i,
    text: 'Link lub kod wygasł albo jest nieprawidłowy',
  },
  {
    match: /refresh token|session expired|bad jwt/i,
    text: 'Sesja wygasła. Zaloguj się ponownie.',
  },
  {
    match: /session.*not.*found/i,
    text: 'Nie znaleziono sesji.',
  },
  {
    match: /rate limit|too many requests|security purposes/i,
    text: 'Zbyt wiele prób. Spróbuj ponownie później.',
  },
  {
    match: /failed to fetch|network/i,
    text: 'Błąd połączenia z internetem.',
  },
  {
    match: /timeout|abort/i,
    text: 'Przekroczono czas oczekiwania.',
  },
]

// User-facing messages produced by our own (Polish) validation/services are
// safe to pass through; raw English/technical messages are never returned.
const POLISH_CHARS_RE = /[ąćęłńóśźż]/i
const POLISH_PREFIX_RE =
  /^(Podaj|Hasło|Pseudonim|Imię|Nazwisko|Miasto|Wiek|Wybierz|Ocena|Konto|Musisz|Nie\s|Możesz|Ten\s|Ta\s|Adres|Sesja|Wystąpił|Przekroczono|Zbyt|Błąd|Nieprawidłow|Konta|Użytkownik)/

function looksLikeSafePolishMessage(message) {
  return POLISH_CHARS_RE.test(message) || POLISH_PREFIX_RE.test(message)
}

function getStatus(error) {
  const status = Number(error?.status ?? error?.statusCode)
  return Number.isInteger(status) ? status : null
}

function getMessage(error) {
  if (typeof error === 'string') return error.trim()
  return String(error?.message || error?.error_description || error?.msg || '').trim()
}

export function translateAuthError(error) {
  if (!error) return FALLBACK_MESSAGE

  const code = typeof error === 'string' ? null : error.code || error.error_code
  if (code && codeMap[code]) return codeMap[code]

  const status = typeof error === 'string' ? null : getStatus(error)
  if (status && statusMap[status]) return statusMap[status]
  if (status >= 500 && status <= 599) {
    return 'Wystąpił błąd serwera. Spróbuj ponownie później.'
  }

  const message = getMessage(error)
  if (!message) return FALLBACK_MESSAGE

  if (messageMap[message]) return messageMap[message]

  for (const { match, text } of partialRules) {
    if (match.test(message)) return text
  }

  if (looksLikeSafePolishMessage(message)) return message

  return FALLBACK_MESSAGE
}

export { FALLBACK_MESSAGE }
