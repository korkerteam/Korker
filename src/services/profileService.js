import { supabase } from '@/lib/supabase.js'

const TABLE = 'users'
const PROFILE_COLUMNS =
  'id, auth_id, nickname, name, surname, age, gender, account_type, city, profile_picture, tutor_post, saved_tutors'
const NICKNAME_RE = /^[\p{L}\p{N}\s._-]+$/u
const ALLOWED_ACCOUNT_TYPES = new Set(['student', 'tutor'])
const ALLOWED_GENDERS = new Set(['male', 'female', 'other'])
const MAX_AGE = 120
const MAX_OFFERS = 5
const MAX_OFFER_PRICE = 1000
const MAX_PICTURE_LENGTH = 2048

const LIMITS = {
  nickname: 30,
  name: 30,
  surname: 30,
  city: 50,
  street: 50,
  homeNumber: 10,
  flatNumber: 10,
  subject: 50,
  description: 300,
  mode: 30,
  format: 30,
}

function validationError(message, code = 'profile_validation') {
  const error = new Error(message)
  error.code = code
  return error
}

function isUniqueViolation(error) {
  return error?.code === '23505' || /duplicate|unique/i.test(error?.message || '')
}

function notifyProfileUpdated(userId) {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('korker-profile-updated', { detail: { userId: userId || null } }),
    )
  }
}

function trimOrNull(value) {
  if (value == null) return null
  const trimmed = String(value).trim()
  return trimmed || null
}

async function resolveUserId(userId) {
  if (userId) return userId
  const { data } = await supabase.auth.getUser()
  return data?.user?.id
}

function normalizeProfileRow(data) {
  if (!data) return null
  return {
    ...data,
    tutor_post: Array.isArray(data.tutor_post)
      ? data.tutor_post
      : data.tutor_post
        ? [data.tutor_post]
        : [],
    saved_tutors: Array.isArray(data.saved_tutors) ? data.saved_tutors : [],
  }
}

export async function fetchProfile(userId) {
  const uid = await resolveUserId(userId)
  if (!uid) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from(TABLE)
    .select(PROFILE_COLUMNS)
    .eq('auth_id', uid)
    .maybeSingle()
  if (error) throw error
  return normalizeProfileRow(data)
}

async function generateUniqueNickname() {
  for (let attempt = 0; attempt < 30; attempt++) {
    const nickname = `user${Math.floor(Math.random() * 99999)}`

    const { data, error } = await supabase
      .from(TABLE)
      .select('auth_id')
      .eq('nickname', nickname)
      .maybeSingle()

    if (error) throw error
    if (!data) return nickname
  }

  return `user${Date.now().toString(36).slice(0, 6)}`
}

function normalizeNickname(nickname) {
  const trimmed = typeof nickname === 'string' ? nickname.replace(/\s+/g, ' ').trim() : ''
  if (!trimmed) return null
  if (trimmed.length > LIMITS.nickname) {
    throw validationError(
      `Pseudonim może mieć maksymalnie ${LIMITS.nickname} znaków`,
      'nickname_invalid',
    )
  }
  if (!NICKNAME_RE.test(trimmed)) {
    throw validationError(
      'Pseudonim może zawierać tylko litery, cyfry, spacje, kropkę, myślnik i podkreślenie',
      'nickname_invalid',
    )
  }
  return trimmed
}

function normalizeAge(age) {
  if (age === '' || age == null) return null
  const value = Number(age)
  if (!Number.isInteger(value) || value < 1 || value > MAX_AGE) {
    throw validationError(`Wiek musi być liczbą całkowitą od 1 do ${MAX_AGE}`, 'age_invalid')
  }
  return value
}

function normalizeGender(gender) {
  const value = trimOrNull(gender)
  if (!value) return null
  const normalized = value.toLowerCase()
  if (!ALLOWED_GENDERS.has(normalized)) {
    throw validationError('Wybierz prawidłową płeć', 'gender_invalid')
  }
  return normalized
}

function normalizeAccountType(accountType) {
  const value = trimOrNull(accountType)
  if (!value) return null
  const normalized = value.toLowerCase()
  if (!ALLOWED_ACCOUNT_TYPES.has(normalized)) {
    throw validationError('Wybierz prawidłowy typ konta', 'account_type_invalid')
  }
  return normalized
}

function normalizePicture(picture) {
  const value = trimOrNull(picture)
  if (!value) return null
  if (value.length > MAX_PICTURE_LENGTH) {
    throw validationError('Adres zdjęcia profilowego jest zbyt długi', 'picture_invalid')
  }
  if (!/^(https?:\/\/|\/|data:image\/)/i.test(value)) {
    throw validationError('Adres zdjęcia profilowego jest nieprawidłowy', 'picture_invalid')
  }
  return value
}

function validateLength(value, max, message) {
  const raw = value == null ? '' : String(value).trim()
  if (raw.length > max) throw validationError(message, 'offer_invalid')
  return raw
}

function normalizeOffers(tutorPost) {
  const offers = Array.isArray(tutorPost) ? tutorPost : tutorPost ? [tutorPost] : []
  if (offers.length > MAX_OFFERS) {
    throw validationError(`Możesz dodać maksymalnie ${MAX_OFFERS} ofert`, 'offer_invalid')
  }

  return offers.map((offer) => {
    if (!offer || typeof offer !== 'object') {
      throw validationError('Oferta korepetytorska jest nieprawidłowa', 'offer_invalid')
    }

    const subject = validateLength(
      offer.subject,
      LIMITS.subject,
      `Przedmiot może mieć maksymalnie ${LIMITS.subject} znaków`,
    )
    const description = validateLength(
      offer.description,
      LIMITS.description,
      `Opis może mieć maksymalnie ${LIMITS.description} znaków`,
    )
    const street = validateLength(
      offer.street,
      LIMITS.street,
      `Ulica może mieć maksymalnie ${LIMITS.street} znaków`,
    )
    const homeNumber = validateLength(
      offer.homeNumber,
      LIMITS.homeNumber,
      `Numer domu może mieć maksymalnie ${LIMITS.homeNumber} znaków`,
    )
    const flatNumber = validateLength(
      offer.flatNumber,
      LIMITS.flatNumber,
      `Numer mieszkania może mieć maksymalnie ${LIMITS.flatNumber} znaków`,
    )

    let price = null
    if (offer.price !== '' && offer.price != null) {
      const parsed = Number(offer.price)
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_OFFER_PRICE) {
        throw validationError(
          `Cena lekcji musi być liczbą od 0 do ${MAX_OFFER_PRICE} zł`,
          'offer_invalid',
        )
      }
      price = parsed
    }

    const mode = trimOrNull(offer.mode ?? offer.lessonPlace ?? offer.lesson_place)
    if (mode && mode.length > LIMITS.mode) {
      throw validationError(
        `Tryb lekcji może mieć maksymalnie ${LIMITS.mode} znaków`,
        'offer_invalid',
      )
    }

    const teachingFormats = Array.isArray(offer.teachingFormats)
      ? offer.teachingFormats
          .filter((format) => typeof format === 'string')
          .map((format) => format.trim())
          .filter(Boolean)
          .slice(0, 5)
          .map((format) => {
            if (format.length > LIMITS.format) {
              throw validationError(
                `Format lekcji może mieć maksymalnie ${LIMITS.format} znaków`,
                'offer_invalid',
              )
            }
            return format
          })
      : []

    return {
      ...offer,
      subject,
      description,
      street,
      homeNumber,
      flatNumber,
      ...(mode ? { mode } : {}),
      price,
      ...(Array.isArray(offer.teachingFormats) ? { teachingFormats } : {}),
    }
  })
}

export async function upsertProfile(input = {}, userId, tutor_post = undefined) {
  const uid = await resolveUserId(userId)
  if (!uid) throw new Error('Not authenticated')

  const has = (key) => Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined
  const { nickname, name, surname, age, gender, account_type, city, profile_picture } = input
  const existingProfile = await fetchProfile(uid)

  const providedNickname = normalizeNickname(nickname)
  if (providedNickname) {
    const { data: duplicate, error: dupError } = await supabase
      .from(TABLE)
      .select('auth_id')
      .eq('nickname', providedNickname)
      .neq('auth_id', uid)
      .maybeSingle()
    if (dupError) throw dupError
    if (duplicate) throw validationError('Ten pseudonim jest już zajęty', 'nickname_taken')
  }

  let normalizedNickname = providedNickname
  if (!normalizedNickname) {
    // Partial updates (e.g. a signup profile insert) must not silently rename
    // an existing account; only generate for a brand new profile.
    normalizedNickname = existingProfile?.nickname || (await generateUniqueNickname())
  }

  const normalizedName = trimOrNull(name)
  const normalizedSurname = trimOrNull(surname)
  if (normalizedName && normalizedName.length > LIMITS.name) {
    throw validationError(`Imię może mieć maksymalnie ${LIMITS.name} znaków`, 'name_invalid')
  }
  if (normalizedSurname && normalizedSurname.length > LIMITS.surname) {
    throw validationError(
      `Nazwisko może mieć maksymalnie ${LIMITS.surname} znaków`,
      'surname_invalid',
    )
  }

  const normalizedCity = trimOrNull(city)
  if (normalizedCity && normalizedCity.length > LIMITS.city) {
    throw validationError(`Miasto może mieć maksymalnie ${LIMITS.city} znaków`, 'city_invalid')
  }

  const normalizedAge = has('age') ? normalizeAge(age) : undefined
  const normalizedGender = has('gender') ? normalizeGender(gender) : undefined
  const normalizedAccountType = has('account_type') ? normalizeAccountType(account_type) : undefined
  const normalizedPicture = has('profile_picture') ? normalizePicture(profile_picture) : undefined
  const normalizedOffers = tutor_post === undefined ? undefined : normalizeOffers(tutor_post)

  const record = { nickname: normalizedNickname }
  if (has('name')) record.name = normalizedName
  if (has('surname')) record.surname = normalizedSurname
  if (normalizedAge !== undefined) record.age = normalizedAge
  if (normalizedGender !== undefined) record.gender = normalizedGender
  if (normalizedAccountType !== undefined) record.account_type = normalizedAccountType
  if (has('city')) record.city = normalizedCity
  if (normalizedPicture !== undefined) record.profile_picture = normalizedPicture
  if (normalizedOffers !== undefined) {
    record.tutor_post = normalizedOffers.length ? normalizedOffers : null
  }

  if (existingProfile) {
    const { data, error } = await supabase
      .from(TABLE)
      .update(record)
      .eq('id', existingProfile.id)
      .select()
      .single()
    if (error) {
      if (isUniqueViolation(error)) {
        throw validationError('Ten pseudonim jest już zajęty', 'nickname_taken')
      }
      throw error
    }
    notifyProfileUpdated(uid)
    return normalizeProfileRow(data)
  }

  const { data, error } = await supabase
    .from(TABLE)
    .insert({ ...record, auth_id: uid })
    .select()
    .single()
  if (error) {
    if (isUniqueViolation(error)) {
      throw validationError('Ten pseudonim jest już zajęty', 'nickname_taken')
    }
    throw error
  }
  notifyProfileUpdated(uid)
  return normalizeProfileRow(data)
}

export async function deleteProfile(userId) {
  const uid = await resolveUserId(userId)
  if (!uid) throw new Error('Not authenticated')

  const existingProfile = await fetchProfile(uid)
  if (existingProfile) {
    const { error } = await supabase.from(TABLE).delete().eq('id', existingProfile.id)
    if (error) throw error
  }

  // The RPC is the authoritative account deletion (auth user + owned rows).
  const { error: rpcError } = await supabase.rpc('delete_user')
  if (rpcError) throw rpcError
  notifyProfileUpdated(null)
}
