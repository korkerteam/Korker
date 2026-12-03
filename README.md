# Korker

Studencki, niekomercyjny projekt aplikacji do wyszukiwania korepetytorów: profile, oceny, czat i
kalendarz lekcji. Vue 3 + Vite + Supabase.

## Wymagania

- Node.js 22.18+ (`.nvmrc`)
- Konto Supabase z tabelami używanymi przez aplikację (`users`, `lesson_requests`, `ratings`,
  `messages`, `notifications`, `blocked_users`, bucket `profile_pictures`).

## Konfiguracja

Utwórz `.env`:

```
VITE_SUPABASE_URL=https://<projekt>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<public-anon-key>
```

Brak tych zmiennych nie wywala aplikacji — pokazuje czerwony baner konfiguracji.

## Skrypty

| Skrypt            | Opis                                 |
| ----------------- | ------------------------------------ |
| `npm run dev`     | serwer developerski Vite             |
| `npm run build`   | build produkcyjny                    |
| `npm run preview` | podgląd builda                       |
| `npm run test`    | testy jednostkowe (Node test runner) |
| `npm run lint`    | sprawdzenie formatowania (Prettier)  |
| `npm run format`  | formatowanie całego repo             |
| `npm run check`   | lint + testy + build                 |

## Produkcja / Nominatim

W trybie developerskim `/nominatim` jest proxowane przez Vite. W produkcji statyczny hosting nie
ma proxy — jeśli dodasz wyszukiwanie adresów przez Nominatim, wystaw własny endpoint (edge function
/ reverse proxy) ustawiający `User-Agent` i `Referer`, z cache i limitem zapytań. Nie wołaj
Nominatim bezpośrednio z przeglądarki (CORS + polityka użycia).

## Dostępność i motywy

- Wszystkie ikony to Material Symbols Rounded przez `AppIcon.vue`.
- Tokeny designu: `src/assets/tokens.css`; motywy jasny/ciemny i wysoki kontrast ustawiane przez
  `data-theme` / `data-contrast` na `<html>`.
- Preferencje systemowe (`prefers-reduced-motion`, `prefers-contrast`, `forced-colors`) są
  respektowane.
