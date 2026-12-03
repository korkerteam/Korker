<script setup>
import AppIcon from '@/components/AppIcon.vue'

const features = [
  {
    icon: 'search',
    title: 'Wyszukiwarka z filtrami',
    text: 'Przedmiot, poziom i lokalizacja. Bez sponsorowanych wyników.',
  },
  {
    icon: 'star_rate',
    title: 'Oceny korepetytorów',
    text: 'Uczniowie wystawiają oceny w skali 1–5, a średnia trafia na profil.',
  },
  {
    icon: 'forum',
    title: 'Czat w aplikacji',
    text: 'Bez wymiany numerów telefonu czy prywatnych adresów e-mail.',
  },
  {
    icon: 'calendar_month',
    title: 'Kalendarz dostępności',
    text: 'Tygodniowy grafik korepetytora widoczny przy wyborze terminu.',
  },
  {
    icon: 'mail',
    title: 'Powiadomienia e-mail',
    text: 'Nowa wiadomość, prośba o lekcję, akceptacja, odrzucenie i odwołanie.',
  },
  {
    icon: 'bookmark_added',
    title: 'Zapisani nauczyciele',
    text: 'Ulubione profile w jednym miejscu, żeby nie szukać ich ponownie.',
  },
]

const faqs = [
  {
    q: 'Czy potrzebuję konta, żeby przeglądać profile?',
    a: 'Nie. Przeglądanie i filtrowanie działa bez logowania. Konto jest potrzebne do czatu, zapisywania nauczycieli i umawiania lekcji.',
  },
  {
    q: 'Jak wygląda rezerwacja lekcji?',
    a: 'Wysyłasz prośbę z wybranym slotem z kalendarza korepetytora. Ma ona status oczekującej, dopóki druga strona jej nie zaakceptuje lub nie odrzuci.',
  },
  {
    q: 'Czy mogę być jednocześnie uczniem i korepetytorem?',
    a: 'Typ konta wybierasz w profilu. Jako korepetytor możesz dodawać oferty i zarządzać dostępnością, a jako uczeń korzystać z wyszukiwarki i czatu.',
  },
  {
    q: 'Skąd biorą się oceny?',
    a: 'Oceny wystawiają zalogowani użytkownicy na profilu korepetytora. Średnia i liczba ocen są widoczne publicznie, a ranking porządkuje korepetytorów według wyniku.',
  },
]
</script>

<template>
  <main class="page">
    <header class="hero">
      <span class="eyebrow">Jak to działa</span>
      <h1>Od wyszukiwania do pierwszej lekcji</h1>
      <p class="lead">
        Korker łączy uczniów z korepetytorami: przeglądasz profile, piszesz na czacie i wysyłasz
        prośbę o termin. Poniżej znajdziesz ścieżkę dla obu stron.
      </p>
      <div class="hero-actions">
        <router-link :to="{ name: 'home', query: { panel: 'search' } }" class="btn btn-primary">
          <AppIcon name="search" :size="20" />
          Znajdź korepetytora
        </router-link>
        <router-link to="/o-projekcie" class="btn btn-secondary">O projekcie</router-link>
      </div>
    </header>

    <section class="paths" aria-label="Ścieżki użytkowników">
      <article class="path-card">
        <div class="path-head">
          <span class="path-icon"><AppIcon name="school" :size="28" /></span>
          <div>
            <h2>Dla ucznia</h2>
            <p>Od filtra do potwierdzonej lekcji.</p>
          </div>
        </div>
        <ol class="steps">
          <li>
            <span class="step-num">01</span>
            <div>
              <h3>Ustaw filtry</h3>
              <p>Przedmiot, poziom i miasto — lista zawęzi się do pasujących ofert.</p>
            </div>
          </li>
          <li>
            <span class="step-num">02</span>
            <div>
              <h3>Przejrzyj profil</h3>
              <p>Cena, forma zajęć, opis, dostępność i oceny innych uczniów.</p>
            </div>
          </li>
          <li>
            <span class="step-num">03</span>
            <div>
              <h3>Napisz na czacie</h3>
              <p>Dopytaj o szczegóły, zanim zarezerwujesz jakikolwiek termin.</p>
            </div>
          </li>
          <li>
            <span class="step-num">04</span>
            <div>
              <h3>Wyślij prośbę o lekcję</h3>
              <p>Wybierz slot z kalendarza i poczekaj na akceptację korepetytora.</p>
            </div>
          </li>
        </ol>
      </article>

      <article class="path-card">
        <div class="path-head">
          <span class="path-icon"><AppIcon name="cast_for_education" :size="28" /></span>
          <div>
            <h2>Dla korepetytora</h2>
            <p>Od profilu do zaakceptowanej lekcji.</p>
          </div>
        </div>
        <ol class="steps">
          <li>
            <span class="step-num">01</span>
            <div>
              <h3>Uzupełnij profil</h3>
              <p>Dane, zdjęcie i typ konta — to podstawa Twojej widoczności.</p>
            </div>
          </li>
          <li>
            <span class="step-num">02</span>
            <div>
              <h3>Dodaj ofertę</h3>
              <p>Przedmiot, poziom, cena, forma zajęć i adres, jeśli uczysz stacjonarnie.</p>
            </div>
          </li>
          <li>
            <span class="step-num">03</span>
            <div>
              <h3>Zaznacz dostępność</h3>
              <p>W kalendarzu wskaż godziny, w których uczniowie mogą proponować lekcje.</p>
            </div>
          </li>
          <li>
            <span class="step-num">04</span>
            <div>
              <h3>Odpowiadaj na prośby</h3>
              <p>Akceptuj, odrzucaj lub odwołuj terminy — druga strona dostaje powiadomienie.</p>
            </div>
          </li>
        </ol>
      </article>
    </section>

    <section class="features" aria-labelledby="features-heading">
      <div class="section-head">
        <h2 id="features-heading">Co masz do dyspozycji</h2>
        <p>Funkcje, które realnie działają w aplikacji.</p>
      </div>
      <div class="feature-grid">
        <article v-for="feature in features" :key="feature.title" class="feature">
          <span class="feature-icon"><AppIcon :name="feature.icon" :size="26" /></span>
          <h3>{{ feature.title }}</h3>
          <p>{{ feature.text }}</p>
        </article>
      </div>
    </section>

    <section class="faq" aria-labelledby="faq-heading">
      <div class="section-head">
        <h2 id="faq-heading">Częste pytania</h2>
      </div>
      <div class="faq-list">
        <details v-for="faq in faqs" :key="faq.q" class="faq-item">
          <summary>
            <span>{{ faq.q }}</span>
            <AppIcon name="expand_more" :size="22" class="faq-chevron" />
          </summary>
          <p>{{ faq.a }}</p>
        </details>
      </div>
    </section>

    <section class="cta">
      <div>
        <h2>Gotowy na pierwszą lekcję?</h2>
        <p>Zacznij od wyszukania korepetytora w swojej okolicy albo dodaj własną ofertę.</p>
      </div>
      <div class="cta-actions">
        <router-link :to="{ name: 'home', query: { panel: 'search' } }" class="btn btn-primary">
          Szukaj korepetycji
        </router-link>
        <router-link :to="{ name: 'home' }" class="btn btn-secondary"
          >Przejdź do panelu</router-link
        >
      </div>
    </section>
  </main>
</template>

<style scoped>
.page {
  padding: 48px 24px 72px;
  background: var(--bg-color);
  color: var(--text);
}

.hero {
  max-width: var(--page-max);
  margin: 0 auto 40px;
  display: grid;
  gap: 18px;
  justify-items: start;
}

.eyebrow {
  display: inline-flex;
  padding: 8px 16px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 0.82rem;
  font-weight: 700;
  border-radius: var(--radius-pill);
  text-transform: uppercase;
  letter-spacing: 0.18em;
}

.hero h1 {
  margin: 0;
  font-size: clamp(2.2rem, 4vw, 3.6rem);
  line-height: 1.04;
  letter-spacing: -0.02em;
  max-width: 820px;
}

.lead {
  margin: 0;
  max-width: 680px;
  color: var(--text-muted);
  font-size: 1.06rem;
  line-height: 1.8;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.paths,
.features,
.faq,
.cta {
  max-width: var(--page-max);
  margin-left: auto;
  margin-right: auto;
}

.paths {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.path-card,
.feature,
.faq-item,
.cta {
  border-radius: var(--radius-lg);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
}

.path-card {
  padding: 30px;
}

.path-head {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 22px;
}

.path-icon,
.feature-icon {
  display: grid;
  place-items: center;
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--accent-strong);
  flex-shrink: 0;
}

.path-icon {
  width: 56px;
  height: 56px;
}

.path-head h2 {
  margin: 0 0 4px;
  font-size: 1.35rem;
}

.path-head p {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.95rem;
}

.steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 18px;
}

.steps li {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-xs);
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 800;
  font-size: 0.85rem;
  flex-shrink: 0;
}

.steps h3 {
  margin: 4px 0;
  font-size: 1rem;
}

.steps p,
.feature p,
.faq-item p,
.cta p,
.section-head p {
  margin: 0;
  color: var(--text-muted);
  line-height: 1.7;
  font-size: 0.94rem;
}

.features,
.faq,
.cta {
  margin-top: 48px;
}

.section-head {
  text-align: center;
  margin-bottom: 24px;
}

.section-head h2 {
  margin: 0;
  font-size: clamp(1.8rem, 3vw, 2.3rem);
}

.section-head p {
  margin: 12px auto 0;
  max-width: 620px;
  line-height: 1.8;
}

.feature-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.feature {
  padding: 24px;
  display: grid;
  gap: 10px;
  align-content: start;
}

.feature-icon {
  width: 48px;
  height: 48px;
}

.feature h3 {
  margin: 0;
  font-size: 1.02rem;
}

.faq-list {
  max-width: 860px;
  margin: 0 auto;
  display: grid;
  gap: 12px;
}

.faq-item {
  padding: 18px 22px;
}

.faq-item summary {
  cursor: pointer;
  font-weight: 700;
  font-size: 1rem;
  list-style: none;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  border-radius: var(--radius-xs);
}

.faq-item summary::-webkit-details-marker {
  display: none;
}

.faq-chevron {
  color: var(--accent-strong);
  transition: transform var(--motion-fast) ease;
}

.faq-item[open] .faq-chevron {
  transform: rotate(180deg);
}

.faq-item p {
  margin-top: 12px;
  line-height: 1.75;
}

.cta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 32px;
}

.cta h2 {
  margin: 0 0 8px;
  font-size: 1.5rem;
}

.cta p {
  max-width: 520px;
}

.cta-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

@media (max-width: 1024px) {
  .paths {
    grid-template-columns: 1fr;
  }

  .feature-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .page {
    padding: 30px 18px 56px;
  }

  .feature-grid {
    grid-template-columns: 1fr;
  }

  .path-card {
    padding: 22px;
  }

  .cta {
    padding: 24px;
  }
}
</style>
