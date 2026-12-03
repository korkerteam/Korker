<script setup>
import AppIcon from '@/components/AppIcon.vue'
</script>

<template>
  <footer class="footer">
    <div class="footer__container">
      <div class="footer__grid">
        <div class="footer__brand">
          <router-link to="/" class="footer__logo" aria-label="Korker — strona główna">
            Korker
          </router-link>
          <p class="footer__description">
            Studencki projekt aplikacji do szukania korepetytorów. Wyszukiwarka, profile, czat i
            kalendarz — bez udawania komercyjnego serwisu.
          </p>
        </div>

        <nav class="footer__column" aria-label="Stopka">
          <h2 class="footer__heading">Projekt</h2>
          <ul class="footer__links">
            <li>
              <router-link to="/jak-to-dziala">
                <AppIcon name="help" :size="18" />
                Jak to działa
              </router-link>
            </li>
            <li>
              <router-link to="/o-projekcie">
                <AppIcon name="info" :size="18" />
                O projekcie
              </router-link>
            </li>
          </ul>
        </nav>
      </div>

      <div class="footer__bottom">
        <p class="footer__copyright">© 2026 Korker — projekt studencki, niekomercyjny.</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.footer {
  background: var(--surface-strong);
  color: var(--text);
  border-top: 1px solid var(--border);
}

.footer__container {
  max-width: var(--page-max);
  margin: 0 auto;
  padding: 40px 24px 28px;
}

.footer__grid {
  display: grid;
  gap: 28px;
  grid-template-columns: 1.5fr minmax(0, 1fr);
}

.footer__brand {
  max-width: 420px;
}

.footer__logo {
  display: inline-flex;
  align-items: center;
  font-size: 1.55rem;
  font-weight: 800;
  color: var(--accent-strong);
  text-decoration: none;
}

.footer__description {
  margin-top: 12px;
  line-height: 1.75;
  color: var(--text-muted);
  font-size: 0.95rem;
}

.footer__column {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.footer__heading {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.footer__links {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.footer__links a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  color: var(--text-muted);
  text-decoration: none;
  font-size: 0.94rem;
  transition:
    color var(--motion-fast) ease,
    transform var(--motion-fast) ease;
}

.footer__links a:hover {
  color: var(--accent-strong);
  transform: translateX(2px);
}

.footer__bottom {
  margin-top: 30px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  border-top: 1px solid var(--border-soft);
  padding-top: 24px;
  gap: 18px;
}

.footer__copyright {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.88rem;
}

@media (max-width: 640px) {
  .footer__container {
    padding: 22px 16px 96px;
  }

  .footer__grid {
    gap: 14px;
    grid-template-columns: 1fr;
  }

  .footer__description {
    margin-top: 8px;
    line-height: 1.45;
    font-size: 0.82rem;
  }

  .footer__links a {
    font-size: 0.85rem;
  }

  .footer__bottom {
    margin-top: 16px;
    padding-top: 12px;
    gap: 10px;
  }

  .footer__copyright {
    font-size: 0.76rem;
  }
}
</style>
