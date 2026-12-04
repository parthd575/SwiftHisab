<script setup lang="ts">
import { LazyMotion, MotionConfig } from 'motion-v';
const features = () => import('./lib/motion-features.ts').then((f) => f.default);
import CursorRing from './components/CursorRing.vue';
import SiteNav from './components/SiteNav.vue';
import HeroSection from './components/HeroSection.vue';
import TradeSection from './components/TradeSection.vue';
import OrderJourney from './components/OrderJourney.vue';
import LeakageGuard from './components/LeakageGuard.vue';
import BillBuilder from './components/BillBuilder.vue';
import DevicesSection from './components/DevicesSection.vue';
import BentoSection from './components/BentoSection.vue';
import CounterSection from './components/CounterSection.vue';
import FaqSection from './components/FaqSection.vue';
import DemoForm from './components/DemoForm.vue';
import SiteFooter from './components/SiteFooter.vue';
</script>

<template>
  <LazyMotion :features="features" strict>
  <MotionConfig reduced-motion="user">
    <a href="#main" class="btn btn-leaf fixed left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
    <CursorRing />
    <SiteNav />
    <main id="main" tabindex="-1">
      <HeroSection />
      <CounterSection />
      <OrderJourney />
      <TradeSection />
      <LeakageGuard />
      <BillBuilder />
      <DevicesSection />
      <BentoSection />
      <FaqSection />
      <DemoForm />
    </main>
    <SiteFooter />
  </MotionConfig>
  </LazyMotion>
</template>
