<script setup>
import AppIcon from '@/components/AppIcon.vue'

const principles = [
  {
    num: '01',
    title: 'Prostota przede wszystkim',
    text: 'Jedna ścieżka: znajdź, napisz, umów. Każdy ekran ma jasne zadanie.',
  },
  {
    num: '02',
    title: 'Bez prowizji',
    text: 'Rozliczenia zostają między uczniem a korepetytorem. Aplikacja nie pośredniczy w płatnościach.',
  },
  {
    num: '03',
    title: 'Prawdziwe dane',
    text: 'Oferty, oceny i dostępność pochodzą od użytkowników — nie z wygenerowanych przykładów.',
  },
]

const facts = [
  { value: '2', label: 'typy kont: uczeń i korepetytor' },
  { value: '10', label: 'przedmiotów do wyboru w ofercie' },
  { value: '1', label: 'panel z czatem, kalendarzem i lekcjami' },
]

const timeline = [
  {
    title: 'Fundament',
    text: 'Konta, profile uczniów i korepetytorów oraz edycja danych i zdjęcia.',
    icon: 'person',
  },
  {
    title: 'Wyszukiwanie',
    text: 'Oferty z przedmiotem, poziomem, ceną i lokalizacją, a do tego filtry i mapa.',
    icon: 'search',
  },
  {
    title: 'Kontakt',
    text: 'Czat między użytkownikami i powiadomienia e-mail o nowych wiadomościach.',
    icon: 'forum',
  },
  {
    title: 'Lekcje',
    text: 'Kalendarz dostępności, prośby o terminy oraz akceptacja, odrzucenie i odwołanie.',
    icon: 'calendar_month',
  },
  {
    title: 'Zaufanie',
    text: 'Oceny w skali 1–5, średnia na profilu i ranking korepetytorów.',
    icon: 'star_rate',
  },
]
</script>

<template>
  <main class="page">
    <header class="hero">
      <span class="eyebrow">O projekcie</span>
      <h1>Korepetycje bez zbędnych pośredników</h1>
      <p class="lead">
        Korker to studencki projekt aplikacji, która łączy uczniów z korepetytorami bezpośrednio:
        bez prowizji, bez reklam i bez udawania korporacyjnego serwisu. Ma po prostu działać.
      </p>
      <div class="hero-actions">
        <router-link to="/jak-to-dziala" class="btn btn-primary">
          <AppIcon name="help" :size="20" />
          Zobacz, jak to działa
        </router-link>
        <router-link :to="{ name: 'home', query: { panel: 'search' } }" class="btn btn-secondary">
          Przejdź do wyszukiwarki
        </router-link>
      </div>
    </header>

    <section class="audience" aria-label="Dla kogo jest Korker">
      <article class="audience-card">
        <span class="audience-icon"><AppIcon name="school" :size="28" /></span>
        <h2>Dla uczniów</h2>
        <p>
          Jedno miejsce, w którym porównasz oferty, sprawdzisz ceny i opinie, napiszesz do
          korepetytora i umówisz termin — bez przekopywania się przez ogłoszenia.
        </p>
      </article>

      <article class="audience-card">
        <span class="audience-icon"><AppIcon name="cast_for_education" :size="28" /></span>
        <h2>Dla korepetytorów</h2>
        <p>
          Profil z ofertą, którą można edytować w każdej chwili, kalendarz dostępności i prośby o
          lekcje w jednym panelu. Bez opłat za wystawienie ogłoszenia.
        </p>
      </article>
    </section>

    <section class="principles" aria-labelledby="principles-heading">
      <div class="section-head">
        <h2 id="principles-heading">Zasady, na których stoi projekt</h2>
        <p>
          Krótka lista rzeczy, których się trzymamy — także wtedy, gdy kusi, żeby dorobić „firmową”
          otoczkę.
        </p>
      </div>
      <div class="principle-grid">
        <article v-for="principle in principles" :key="principle.num" class="principle">
          <span class="principle-num">{{ principle.num }}</span>
          <h3>{{ principle.title }}</h3>
          <p>{{ principle.text }}</p>
        </article>
      </div>
    </section>

    <section class="facts" aria-label="Liczby projektu">
      <div v-for="fact in facts" :key="fact.label" class="fact">
        <strong>{{ fact.value }}</strong>
        <span>{{ fact.label }}</span>
      </div>
    </section>

    <section class="history" aria-labelledby="history-heading">
      <div class="section-head">
        <h2 id="history-heading">Jak projekt dojrzewał</h2>
        <p>Kolejne etapy, każdy z działającą funkcją na końcu.</p>
      </div>
      <ol class="timeline">
        <li v-for="step in timeline" :key="step.title">
          <span class="timeline-dot" aria-hidden="true"></span>
          <div>
            <h3>
              <AppIcon :name="step.icon" :size="18" />
              {{ step.title }}
            </h3>
            <p>{{ step.text }}</p>
          </div>
        </li>
      </ol>
    </section>

    <section class="cta">
      <div>
        <h2>Najlepiej zobaczyć to w praktyce</h2>
        <p>Przejdź przez aplikację jak użytkownik — to najszybszy sposób, żeby ocenić projekt.</p>
      </div>
      <div class="cta-actions">
        <router-link :to="{ name: 'home', query: { panel: 'search' } }" class="btn btn-primary">
          Otwórz wyszukiwarkę
        </router-link>
        <router-link to="/jak-to-dziala" class="btn btn-secondary">Jak to działa</router-link>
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
  line-height: 1.05;
  letter-spacing: -0.02em;
  max-width: 760px;
}

.lead {
  margin: 0;
  max-width: 660px;
  color: var(--text-muted);
  font-size: 1.06rem;
  line-height: 1.8;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.audience,
.principles,
.facts,
.history,
.cta {
  max-width: var(--page-max);
  margin-left: auto;
  margin-right: auto;
}

.audience {
  display: grid;
  gap: 18px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.audience-card,
.principle,
.fact,
.cta {
  border-radius: var(--radius-lg);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
}

.audience-card {
  padding: 30px;
  display: grid;
  gap: 12px;
  align-content: start;
}

.audience-icon,
.principle-num {
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 800;
  flex-shrink: 0;
}

.audience-icon {
  width: 54px;
  height: 54px;
  border-radius: var(--radius-sm);
}

.audience-card h2 {
  margin: 0;
  font-size: 1.3rem;
}

.audience-card p,
.principle p,
.fact span,
.timeline p,
.cta p,
.section-head p {
  margin: 0;
  color: var(--text-muted);
  line-height: 1.75;
  font-size: 0.95rem;
}

.principles,
.history,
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
  max-width: 640px;
  line-height: 1.8;
}

.principle-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.principle {
  padding: 26px 24px;
  display: grid;
  gap: 10px;
  align-content: start;
}

.principle-num {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-xs);
  font-size: 0.9rem;
}

.principle h3 {
  margin: 0;
  font-size: 1.05rem;
}

.facts {
  margin-top: 40px;
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.fact {
  padding: 22px 24px;
  display: grid;
  gap: 6px;
  text-align: center;
}

.fact strong {
  font-size: 2rem;
  line-height: 1;
  color: var(--accent-strong);
}

.timeline {
  list-style: none;
  margin: 0 auto;
  padding: 0 0 0 8px;
  max-width: 760px;
  display: grid;
}

.timeline li {
  position: relative;
  display: flex;
  gap: 20px;
  padding: 0 0 26px 26px;
  border-left: 2px solid var(--border);
}

.timeline li:last-child {
  border-left-color: transparent;
  padding-bottom: 0;
}

.timeline-dot {
  position: absolute;
  left: -8px;
  top: 4px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-soft);
}

.timeline h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 4px;
  font-size: 1.05rem;
}

.timeline h3 .material-symbols-rounded {
  color: var(--accent-strong);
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

@media (max-width: 900px) {
  .audience,
  .principle-grid,
  .facts {
    grid-template-columns: 1fr;
  }

  .page {
    padding: 30px 18px 56px;
  }

  .audience-card,
  .cta {
    padding: 24px;
  }
}
</style>
