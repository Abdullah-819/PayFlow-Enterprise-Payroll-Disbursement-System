// Deterministic workload generator for the OS Lab.
// The same (size, seed) always produces the same jobs, so every scheduler is compared on identical input.
const Workload = {
  PRESETS: [
    { key: 'sample', label: 'Sample (5 jobs)', n: 5 },
    { key: '50', label: '50 jobs', n: 50 },
    { key: '150', label: '150 jobs', n: 150 },
    { key: '200', label: '200 jobs', n: 200 },
  ],

  // mulberry32: small, fast, seedable PRNG
  rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  // Burst times are skewed like real batch work: mostly short, some medium, a few long jobs.
  // Arrivals are spread so jobs arrive a little faster than the CPU can finish them,
  // which builds a queue and makes the schedulers behave differently.
  generate(n, seed) {
    const r = this.rng(seed);
    const depts = ['Engineering', 'Finance', 'HR', 'Operations', 'Sales', 'Support'];
    const spread = n * 7;
    const raw = [];
    for (let i = 0; i < n; i++) {
      const roll = r();
      const burst = roll < 0.70 ? 1 + Math.floor(r() * 8) : roll < 0.95 ? 9 + Math.floor(r() * 12) : 21 + Math.floor(r() * 20);
      raw.push({ dept: depts[Math.floor(r() * depts.length)], arrival: Math.floor(r() * spread), burst, priority: Math.floor(r() * 10) });
    }
    raw.sort((a, b) => a.arrival - b.arrival);
    raw[0].arrival = 0;
    return raw.map((j, i) => ({
      id: 'J' + String(i + 1).padStart(3, '0'), name: j.dept + ' batch ' + (i + 1),
      arrival: j.arrival, burst: j.burst, priority: j.priority,
    }));
  },
};
