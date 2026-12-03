import test from 'node:test'
import assert from 'node:assert/strict'
import { translateAuthError, FALLBACK_MESSAGE } from '../src/utils/authErrors.js'
import {
  buildLikedTeachersState,
  buildLikedTeachersStateDetailed,
} from '../src/utils/savedTutorState.js'

test('translateAuthError maps known Supabase codes', () => {
  assert.equal(
    translateAuthError({ code: 'invalid_credentials' }),
    'Nieprawidłowy adres email lub hasło',
  )
  assert.equal(translateAuthError({ code: 'weak_password' }), 'Hasło jest zbyt słabe')
})

test('translateAuthError maps HTTP statuses and falls back to Polish', () => {
  assert.equal(translateAuthError({ status: 403 }), 'Brak uprawnień do tej operacji.')
  assert.equal(translateAuthError({ message: 'Something exploded' }), FALLBACK_MESSAGE)
  assert.equal(translateAuthError(null), FALLBACK_MESSAGE)
})

test('translateAuthError passes through safe Polish validation messages', () => {
  assert.equal(
    translateAuthError({ message: 'Podaj prawidłowy adres email' }),
    'Podaj prawidłowy adres email',
  )
  assert.equal(
    translateAuthError('Wybierz przynajmniej jeden termin'),
    'Wybierz przynajmniej jeden termin',
  )
})

test('buildLikedTeachersState preserves like order and id type', () => {
  const profiles = [
    { auth_id: 'b', id: 2, account_type: 'tutor' },
    { auth_id: 'a', id: 1, account_type: 'tutor' },
  ]
  const result = buildLikedTeachersState(['a', 'b'], profiles, false)
  assert.deepEqual(
    result.map((profile) => profile.auth_id),
    ['a', 'b'],
  )
  assert.equal(typeof result[0].id, 'number')
})

test('buildLikedTeachersState reports missing ids without breaking array consumers', () => {
  const { profiles, missingAuthIds } = buildLikedTeachersStateDetailed(
    ['a', 'missing'],
    [{ auth_id: 'a', id: 1, account_type: 'tutor' }],
    false,
  )
  assert.equal(profiles.length, 1)
  assert.deepEqual(missingAuthIds, ['missing'])

  const result = buildLikedTeachersState(
    ['a', 'missing'],
    [{ auth_id: 'a', id: 1, account_type: 'tutor' }],
    false,
  )
  assert.deepEqual(result.missingAuthIds, ['missing'])
  assert.equal(Object.keys(result).includes('missingAuthIds'), false)
})

test('buildLikedTeachersState inverts the filter for tutor accounts', () => {
  const profiles = [
    { auth_id: 's', account_type: 'student' },
    { auth_id: 't', account_type: 'tutor' },
  ]
  const studentView = buildLikedTeachersState(['s', 't'], profiles, false)
  const tutorView = buildLikedTeachersState(['s', 't'], profiles, true)
  assert.deepEqual(
    studentView.map((p) => p.auth_id),
    ['t'],
  )
  assert.deepEqual(
    tutorView.map((p) => p.auth_id),
    ['s'],
  )
})

test('buildLikedTeachersState de-duplicates and trims ids', () => {
  const profiles = [{ auth_id: 'abc', account_type: 'tutor' }]
  const result = buildLikedTeachersState([' abc ', 'abc', ''], profiles, false)
  assert.equal(result.length, 1)
})
