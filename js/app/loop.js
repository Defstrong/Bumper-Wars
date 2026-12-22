const STEP = 1 / 60;

/** Игра считается шагами по 1/60 с независимо от частоты экрана */
export function startLoop({ input, step, render }) {
  let last = performance.now(), acc = 0;
  const frame = now => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now; acc += dt;
    input(dt);
    // небольшой допуск: на мониторе 60 Гц кадр бывает чуть короче шага, и без него картинка дёргается
    while (acc >= STEP - 0.001) { step(STEP); acc -= STEP; }
    render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
