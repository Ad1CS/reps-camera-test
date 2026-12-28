// The kinds of movement in a gym. Every exercise in library.js is one of these.
//
//   signal   the measurement from body.js that goes back and forth, and where it starts:
//            'high' if it's largest at the start of a rep, 'low' if smallest
//   swing    the smallest change that counts as a rep
//   film     where the camera sees it best: [degrees from the front, height of the phone]
//   needs    joints that have to be visible
//   checks   what the camera can judge. `at: 'hard'` looks at the hardest point of a rep, 'always' at the whole
//            rep, 'drift' at how far something moves away from where it started, 'range' compares with your best rep
//   avoid    common mistakes: [what goes wrong, what to do]
//
// The limits come from what the tracking library reports for a test person (see tests/mannequin.mjs), which is
// less extreme than reality: a straight arm (175°) reads as about 160°, a fully bent one (40°) as about 75°.

const FULL = { id: 'range', label: 'Full range', cue: 'Go all the way', at: 'range', min: 0.72 };
const still = (max, cue = 'Keep your upper body still', label = 'Body still') => ({ id: 'still', label, cue, at: 'drift', key: 'lean', max });
const elbows = max => ({ id: 'elbows', label: 'Elbows still', cue: 'Keep your elbows in place', at: 'drift', key: 'arm', max });

const LEGS = ['hip', 'knee', 'ankle'], ARMS = ['shoulder', 'elbow', 'wrist'];

export const MOVEMENTS = {
  // ---------- Legs ----------
  squat: {
    name: 'Squat', signal: ['knee', 'high'], swing: 15, film: [45, 'hip'], needs: LEGS,
    checks: [
      { id: 'depth', label: 'Depth', cue: 'Go lower', at: 'hard', key: 'knee', max: 110 },
      { id: 'chest', label: 'Chest up', cue: 'Lift your chest', at: 'always', key: 'lean', max: 48 },
    ],
    avoid: [
      ['Stopping too high', 'Use less weight and go down until your thighs are level.'],
      ['Chest falling forward', 'Brace your stomach and keep the weight over the middle of your feet.'],
      ['Heels lifting', 'Push through your whole foot. A wider stance often helps.'],
    ],
  },
  legpress: {
    name: 'Leg press', signal: ['knee', 'high'], swing: 16, film: [80, 'hip'], needs: LEGS,
    checks: [{ id: 'depth', label: 'Depth', cue: 'Go lower', at: 'hard', key: 'knee', max: 112 }, FULL],
    avoid: [
      ['Hips rolling off the pad', 'Stop just before your lower back lifts. That’s your full depth.'],
      ['Locking the knees hard', 'Stop just short of straight and keep the tension.'],
    ],
  },
  lunge: {
    name: 'Lunge', signal: ['knee', 'high'], swing: 17, film: [80, 'hip'], needs: LEGS,
    checks: [
      { id: 'depth', label: 'Depth', cue: 'Go lower', at: 'hard', key: 'knee', max: 118 },
      { id: 'chest', label: 'Upright', cue: 'Stay upright', at: 'always', key: 'lean', max: 42 },
    ],
    avoid: [
      ['Steps that are too short', 'Step far enough that both knees can bend to a right angle.'],
      ['Leaning over the front leg', 'Drop straight down instead of moving forward.'],
    ],
  },
  hinge: {
    name: 'Deadlift', signal: ['hip', 'high'], swing: 32, film: [85, 'hip'], needs: ['shoulder', 'hip', 'knee'], startsFar: true,
    checks: [{ id: 'hinge', label: 'Hips back', cue: 'Push your hips back, not down', at: 'always', key: 'knee', min: 100 }, FULL],
    avoid: [
      ['Rounding your back', 'Brace your stomach and lift your chest before the weight moves. The camera can’t see this one, so check your video.'],
      ['Weight drifting away', 'Keep it close to your legs all the way up and down.'],
      ['Leaning back at the top', 'Finish standing tall and squeeze your glutes.'],
    ],
  },
  thrust: {
    name: 'Hip thrust', signal: ['hip', 'low'], swing: 24, film: [80, 'floor'], needs: ['shoulder', 'hip', 'knee'],
    checks: [FULL],
    avoid: [
      ['Arching your lower back', 'Tuck your chin and ribs down, and finish with your glutes.'],
      ['Feet too far away', 'At the top your shins should be upright.'],
    ],
  },
  legcurl: {
    name: 'Lying leg curl', signal: ['knee', 'high'], swing: 28, film: [80, 'hip'], needs: LEGS,
    checks: [FULL],
    avoid: [
      ['Hips lifting off the pad', 'Press your hips down. If they still lift, use less weight.'],
      ['Letting the weight drop', 'Take two seconds to lower it.'],
    ],
  },
  seatedcurl: {
    name: 'Seated leg curl', signal: ['knee', 'high'], swing: 28, film: [70, 'hip'], needs: LEGS,
    checks: [FULL],
    avoid: [
      ['Sitting too far forward', 'Line your knees up with the machine’s turning point and sit against the pad.'],
      ['Letting the weight drop', 'Take two seconds on the way back.'],
    ],
  },
  legextension: {
    name: 'Leg extension', signal: ['knee', 'low'], swing: 28, film: [70, 'hip'], needs: LEGS,
    checks: [FULL],
    avoid: [
      ['Kicking the weight up', 'Lift smoothly and hold the top for a moment.'],
      ['Hips lifting off the seat', 'Hold the handles and stay down in the seat.'],
    ],
  },
  calf: {
    name: 'Calf raise', signal: ['hipRise', 'low'], swing: 0.07, film: [85, 'floor'], needs: LEGS, faint: true,
    checks: [FULL],
    avoid: [
      ['Bouncing', 'Pause for a second at the top and at the bottom.'],
      ['Half reps', 'Let your heels drop all the way before you push up.'],
    ],
  },
  seatedcalf: {
    name: 'Seated calf raise', signal: ['kneeRise', 'low'], swing: 0.06, film: [80, 'floor'], needs: LEGS, faint: true,
    checks: [FULL],
    avoid: [['Bouncing', 'Pause for a second at the top and at the bottom.'], ['Half reps', 'Let your heels drop all the way before you push up.']],
  },
  abduction: {
    name: 'Hip abduction', signal: ['knees', 'low'], swing: 0.14, film: [10, 'hip'], needs: ['hip', 'knee'],
    checks: [FULL],
    avoid: [['Swinging your body', 'Keep your back on the pad and move only your legs.'], ['Letting the weight slam', 'Close your legs slowly.']],
  },
  adduction: {
    name: 'Hip adduction', signal: ['knees', 'high'], swing: 0.14, film: [10, 'hip'], needs: ['hip', 'knee'],
    checks: [FULL],
    avoid: [['Starting too wide', 'Choose a start position you can control without strain.'], ['Letting the weight pull you open', 'Open your legs slowly.']],
  },
  kickback: {
    name: 'Glute kickback', signal: ['split', 'low'], swing: 0.16, film: [65, 'hip'], needs: LEGS,
    checks: [still(16), FULL],
    avoid: [['Arching your lower back', 'Move only from the hip and stop when your back starts to bend.'], ['Swinging the leg', 'Push back slowly and squeeze.']],
  },

  // ---------- Chest ----------
  press: {
    name: 'Bench press', signal: ['reach', 'high'], swing: 0.1, film: [65, 'bench'], needs: ARMS,
    checks: [FULL],
    avoid: [
      ['Elbows flared straight out', 'Keep them at about 45 to 60 degrees from your body.'],
      ['Bouncing off your chest', 'Touch lightly, then press.'],
      ['Shoulders rolling forward', 'Pull your shoulder blades together and keep them there.'],
    ],
  },
  chestpress: {
    name: 'Chest press', signal: ['elbow', 'low'], swing: 24, film: [70, 'chest'], needs: ARMS,
    checks: [still(14), FULL],
    avoid: [['Seat too low or too high', 'The handles should line up with the middle of your chest.'], ['Shoulders rolling forward', 'Keep your shoulder blades back against the pad.']],
  },
  pushup: {
    name: 'Push-up', signal: ['elbow', 'high'], swing: 14, film: [80, 'floor'], needs: ['shoulder', 'elbow', 'wrist', 'hip'],
    checks: [
      { id: 'depth', label: 'Depth', cue: 'Go lower', at: 'hard', key: 'elbow', max: 130 },
      { id: 'line', label: 'Straight body', cue: 'Keep your body straight', at: 'always', key: 'line', min: 160 },
    ],
    avoid: [['Hips sagging', 'Squeeze your glutes and stomach, or put your knees down.'], ['Only going halfway', 'Do fewer, or raise your hands on a bench, and go all the way down.']],
  },
  dip: {
    name: 'Dip', signal: ['elbow', 'high'], swing: 20, film: [60, 'chest'], needs: ARMS,
    checks: [FULL],
    avoid: [['Going too deep', 'Stop when your upper arms are level with the floor.'], ['Shoulders up by your ears', 'Push your shoulders down before you start.']],
  },
  fly: {
    name: 'Cable fly', signal: ['hands', 'high'], swing: 0.3, film: [10, 'chest'], needs: ARMS,
    checks: [still(18), FULL],
    avoid: [['Bending your elbows more and more', 'Keep the same slight bend all the way through.'], ['Leaning into it', 'Stay still and let your chest bring your hands together.']],
  },
  benchfly: {
    name: 'Dumbbell fly', signal: ['reach', 'high'], swing: 0.12, film: [60, 'bench'], needs: ARMS,
    checks: [FULL],
    avoid: [['Going too heavy', 'If your elbows bend a lot, it’s a press. Use less weight.'], ['Lowering too far', 'Stop when your hands are level with your chest.']],
  },
  pullover: {
    name: 'Pullover', signal: ['arm', 'low'], swing: 30, film: [85, 'bench'], needs: ARMS,
    checks: [FULL],
    avoid: [['Bending your elbows', 'Keep a slight bend that doesn’t change.'], ['Ribs flaring up', 'Keep your lower back close to the bench.']],
  },

  // ---------- Back ----------
  pulldown: {
    name: 'Pulldown', signal: ['arm', 'high'], swing: 36, film: [45, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [still(16, 'Stop leaning back'), FULL],
    avoid: [['Swinging back', 'Lean back slightly, then stay there.'], ['Pulling with your hands', 'Think about driving your elbows down.'], ['Pulling behind your neck', 'Bring the bar to your upper chest.']],
  },
  pullup: {
    name: 'Pull-up', signal: ['arm', 'high'], swing: 36, film: [45, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [FULL],
    avoid: [['Kicking or swinging', 'Cross your feet and tighten your stomach.'], ['Half reps', 'Start each one from straight arms.']],
  },
  row: {
    name: 'Seated row', signal: ['elbow', 'high'], swing: 24, film: [80, 'chest'], needs: ARMS,
    checks: [{ id: 'still', label: 'Body still', cue: 'Stop rocking back and forth', at: 'drift', key: 'hip', max: 27 }, FULL],
    avoid: [['Rocking back and forth', 'Sit tall and move only your arms and shoulder blades.'], ['Shrugging', 'Keep your shoulders down and pull your elbows back.']],
  },
  bentrow: {
    name: 'Bent-over row', signal: ['wristRise', 'low'], swing: 0.18, film: [75, 'hip'], needs: ARMS,
    checks: [still(18, 'Keep your back at the same angle'), FULL],
    avoid: [['Standing up as you pull', 'Keep your back at the same angle and use less weight.'], ['Rounding your back', 'Brace your stomach and keep your chest up.']],
  },
  straightarm: {
    name: 'Straight-arm pulldown', signal: ['arm', 'high'], swing: 38, film: [80, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [still(16), FULL],
    avoid: [['Bending your elbows', 'Keep your arms almost straight.'], ['Using your bodyweight', 'Lean forward a little, then stay still.']],
  },
  shrug: {
    name: 'Shrug', signal: ['wristRise', 'low'], swing: 0.08, film: [20, 'chest'], needs: ARMS, faint: true,
    checks: [FULL],
    avoid: [['Rolling your shoulders', 'Go straight up and straight down.'], ['Bending your arms', 'Your arms are only hooks. Let your shoulders lift.']],
  },

  // ---------- Shoulders ----------
  overhead: {
    name: 'Shoulder press', signal: ['arm', 'low'], swing: 36, film: [45, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [{ id: 'still', label: 'No leaning back', cue: 'Stop leaning back', at: 'drift', key: 'lean', max: 7 }, FULL],
    avoid: [['Leaning back', 'Squeeze your glutes and pull your ribs down.'], ['Stopping short', 'Finish with straight arms, the weight above your head.']],
  },
  raise: {
    name: 'Lateral raise', signal: ['arm', 'low'], swing: 26, film: [15, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [still(9, 'Stop swinging', 'No swinging'), FULL],
    avoid: [['Swinging the weight up', 'Use less weight and lift with your shoulders.'], ['Lifting too high', 'Stop when your hands are level with your shoulders.']],
  },
  frontraise: {
    name: 'Front raise', signal: ['arm', 'low'], swing: 26, film: [60, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [still(9, 'Stop swinging', 'No swinging'), FULL],
    avoid: [['Swinging the weight up', 'Use less weight and tighten your stomach.'], ['Dropping it down', 'Lower it for two seconds.']],
  },
  uprightrow: {
    name: 'Upright row', signal: ['arm', 'low'], swing: 26, film: [15, 'chest'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [still(13, 'Stop swinging', 'No swinging'), FULL],
    avoid: [['Pulling too high', 'Stop when your elbows are level with your shoulders.'], ['Grip too narrow', 'Hold it at shoulder width to protect your shoulders.']],
  },
  rearfly: {
    name: 'Bent-over reverse fly', signal: ['reach', 'low'], swing: 0.13, film: [25, 'hip'], needs: ARMS,
    checks: [still(18, 'Keep your back at the same angle'), FULL],
    avoid: [['Standing up as you lift', 'Keep your back at the same angle.'], ['Turning it into a row', 'Keep your arms wide and almost straight.']],
  },
  reversefly: {
    name: 'Reverse fly', signal: ['hands', 'low'], swing: 0.3, film: [15, 'chest'], needs: ARMS,
    checks: [still(14), FULL],
    avoid: [['Leaning back', 'Stay against the pad and move only your arms.'], ['Shrugging', 'Keep your shoulders down and squeeze your shoulder blades.']],
  },

  // ---------- Arms ----------
  curl: {
    name: 'Curl', signal: ['elbow', 'high'], swing: 28, film: [45, 'chest'], needs: ARMS,
    checks: [
      { id: 'top', label: 'Full bend', cue: 'Curl all the way up', at: 'hard', key: 'elbow', max: 98 },
      elbows(36), { id: 'still', label: 'No swinging', cue: 'Stop swinging', at: 'always', key: 'lean', max: 15 },
    ],
    avoid: [['Swinging your back', 'Use less weight. Only your forearms should move.'], ['Elbows drifting forward', 'Pin them to your sides.'], ['Dropping the weight', 'Lower it slowly until your arms are straight.']],
  },
  preacher: {
    name: 'Preacher curl', signal: ['elbow', 'high'], swing: 28, film: [65, 'chest'], needs: ARMS,
    checks: [still(14), FULL],
    avoid: [['Elbows lifting off the pad', 'Keep the backs of your arms on the pad all the time.'], ['Dropping to the bottom', 'Lower slowly, and stop just before your arms lock.']],
  },
  pushdown: {
    name: 'Pushdown', signal: ['elbow', 'low'], swing: 24, film: [55, 'chest'], needs: ARMS,
    checks: [elbows(19), still(12), FULL],
    avoid: [['Elbows moving forward and back', 'Pin them to your sides.'], ['Leaning over the bar', 'Stand tall and push with your triceps, not your weight.']],
  },
  machineextension: {
    name: 'Machine triceps extension', signal: ['elbow', 'low'], swing: 24, film: [75, 'chest'], needs: ARMS,
    checks: [elbows(24), FULL],
    avoid: [['Elbows lifting off the pad', 'Keep your upper arms flat on it all the time.'], ['Letting the weight pull you back', 'Bend your arms slowly.']],
  },
  overheadtriceps: {
    name: 'Overhead extension', signal: ['elbow', 'high'], swing: 20, film: [60, 'chest'], needs: ARMS,
    checks: [still(12), FULL],
    avoid: [['Elbows flaring out', 'Keep them pointing forward, close to your head.'], ['Arching your back', 'Tighten your stomach and glutes.']],
  },
  skullcrusher: {
    name: 'Lying triceps extension', signal: ['elbow', 'high'], swing: 24, film: [80, 'bench'], needs: ARMS,
    checks: [elbows(30), FULL],
    avoid: [['Moving your upper arms', 'Keep them upright and bend only at the elbows.'], ['Elbows flaring out', 'Keep them shoulder width apart.']],
  },
  trikickback: {
    name: 'Triceps kickback', signal: ['wristRise', 'low'], swing: 0.14, film: [80, 'hip'], needs: ARMS,
    checks: [elbows(26), still(14), FULL],
    avoid: [['Dropping your elbow', 'Keep your upper arm level with your body.'], ['Swinging the weight', 'Use less weight and stop when your arm is straight.']],
  },

  // ---------- Core ----------
  crunch: {
    name: 'Crunch', signal: ['lean', 'high'], swing: 14, film: [80, 'floor'], needs: ['shoulder', 'hip'],
    checks: [FULL],
    avoid: [['Pulling on your neck', 'Rest your hands lightly and look at the ceiling.'], ['Using momentum', 'Curl up slowly, one part of your back at a time.']],
  },
  cablecrunch: {
    name: 'Cable crunch', signal: ['hip', 'high'], swing: 20, film: [80, 'hip'], needs: ['shoulder', 'hip', 'knee'],
    checks: [FULL],
    avoid: [['Sitting back onto your heels', 'Keep your hips still and curl your ribs towards them.'], ['Pulling with your arms', 'Hold the rope still by your head.']],
  },
  legraise: {
    name: 'Leg raise', signal: ['hip', 'high'], swing: 26, film: [80, 'hip'], needs: ['shoulder', 'hip', 'knee'],
    checks: [FULL],
    avoid: [['Swinging', 'Pause at the bottom of each rep.'], ['Lower back lifting', 'Lower your legs only as far as your back stays flat.']],
  },
  sidebend: {
    name: 'Side bend', signal: ['lean', 'low'], swing: 9, film: [15, 'chest'], needs: ['shoulder', 'hip'], faint: true,
    checks: [FULL],
    avoid: [['Leaning forward', 'Bend straight to the side, as if between two walls.'], ['Weights in both hands', 'Hold one. Two cancel each other out.']],
  },
  rollout: {
    name: 'Ab rollout', signal: ['arm', 'low'], swing: 24, film: [85, 'floor'], needs: ['shoulder', 'elbow', 'hip'],
    checks: [FULL],
    avoid: [['Hips sagging', 'Squeeze your glutes and only go as far as you can hold it.'], ['Pulling back with your arms', 'Pull your ribs towards your hips to come back.']],
  },
};

/** Movements that begin by letting the weight down. The others begin by lifting it. */
const LOWERING = new Set(['squat', 'legpress', 'lunge', 'hinge', 'press', 'pushup', 'dip', 'benchfly', 'pullover', 'overheadtriceps', 'skullcrusher', 'sidebend', 'rollout']);
export const lowersFirst = movement => LOWERING.has(movement);

const HEIGHT = { floor: 'on the floor', bench: 'at bench height', hip: 'at hip height', chest: 'at chest height' };

/** Where to put the phone for a movement, in one sentence. */
export function filming(movement) {
  const [angle, height] = MOVEMENTS[movement].film;
  const place = angle <= 25 ? 'in front of you' : angle <= 60 ? 'in front of you and off to one side' : 'to your side';
  return `Put the phone ${HEIGHT[height]}, 2 to 3 metres away, ${place}. Your whole body should be in the picture.`;
}
