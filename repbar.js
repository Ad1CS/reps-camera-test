// A bar that gets one plate for every rep: full and coloured for a good one, small and white for one to work on.
export function showReps(holder, reps, { animate = false } = {}) {
  const plates = holder.children;
  while (plates.length > reps.length) plates[plates.length - 1].remove();
  reps.forEach((rep, i) => {
    let plate = plates[i];
    if (!plate) {
      plate = document.createElement('i');
      if (animate) plate.classList.add('slide');
      holder.append(plate);
    }
    plate.classList.toggle('off', rep.good === false);
  });
}
/** All plates slide on one after another. */
export function dropReps(holder, reps) {
  holder.replaceChildren();
  showReps(holder, reps, { animate: true });
  [...holder.children].forEach((plate, i) => { plate.style.animationDelay = `${Math.min(i * 70, 900)}ms`; });
}
