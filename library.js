import { MORE } from './library-more.js';

// Every exercise in the app. Each is one of the movements in movements.js, which decides how it's counted and judged.
// The first exercise of a movement is the one suggested when the app recognises that movement.

export const MUSCLES = {
  chest: 'Chest', back: 'Back', traps: 'Traps', lowerback: 'Lower back', shoulders: 'Shoulders',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', adductors: 'Inner thighs',
};
export const GEAR = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Smith machine', 'Bodyweight', 'Kettlebell', 'Band', 'Plate', 'Landmine', 'Ball', 'Cardio machine'];
/** The headings in the list: the main muscle, or one of these. */
export const AREAS = { ...MUSCLES, full: 'Full body', cardio: 'Cardio' };

// id | name | movement | main muscle | other muscles | equipment | drawing | steps, separated by /
// After the movement: `one` when arms or legs work one at a time, `full` for the whole body, `no:` leaves out a
// check that doesn't fit this exercise. `-` instead of a drawing: only the animation shows it.
const TABLE = `
bench-press | Bench press | press | chest | triceps shoulders | Barbell | bench-press | Lie with your eyes under the bar and your feet flat on the floor. / Grip slightly wider than your shoulders and pull your shoulder blades together. / Lower the bar to the middle of your chest. / Press up until your arms are straight.
incline-bench-press | Incline bench press | press | chest | shoulders triceps | Barbell | incline-bench-press | Set the bench to about 30 degrees. / Grip slightly wider than your shoulders. / Lower the bar to your upper chest. / Press straight up, not forward.
decline-bench-press | Decline bench press | press | chest | triceps shoulders | Barbell | decline-barbell-bench-press | Hook your legs under the pads before you lie back. / Take the bar with straight arms. / Lower it to the bottom of your chest. / Press up until your arms are straight.
wide-bench-press | Wide-grip bench press | press | chest | shoulders triceps | Barbell | wide-grip-bench-press | Grip a hand’s width wider than usual. / Keep your shoulder blades pulled together. / Lower slowly to the middle of your chest. / Press up and stop just before your elbows lock.
dumbbell-bench-press | Dumbbell bench press | press | chest | triceps shoulders | Dumbbell | bench-press-dumbbell | Sit with the weights on your thighs, then lie back and bring them over your chest. / Lower them beside your chest, elbows at about 45 degrees. / Press up until your arms are straight. / Keep the weights from banging together.
incline-dumbbell-press | Incline dumbbell press | press | chest | shoulders triceps | Dumbbell | dumbbell-incline-bench-press | Set the bench to about 30 degrees. / Hold the weights at your upper chest, palms forward. / Press up and slightly together. / Lower until you feel a stretch across your chest.
decline-dumbbell-press | Decline dumbbell press | press | chest | triceps | Dumbbell | decline-dumbbell-bench-press | Lock your legs in and lie back with the weights at your chest. / Press up over your lower chest. / Lower slowly beside your ribs.
neutral-dumbbell-press | Neutral-grip incline press | press | chest | shoulders triceps | Dumbbell | hammer-grip-incline-bench-press | Hold the dumbbells with your palms facing each other. / Press up until your arms are straight. / Lower with your elbows close to your body.
one-arm-dumbbell-press | One-arm bench press | press one | chest | triceps abs | Dumbbell | one-arm-bench-press | Hold one dumbbell over your shoulder with a straight arm. / Brace your stomach so you don’t roll to the side. / Lower beside your chest, then press up. / Do all reps, then change arms.
smith-bench-press | Smith machine bench press | press | chest | triceps shoulders | Smith machine | smith-machine-bench-press | Place the bench so the bar comes down to the middle of your chest. / Turn the bar to unhook it. / Lower under control and press up. / Turn it back to lock it when you finish.
smith-incline-press | Smith machine incline press | press | chest | shoulders triceps | Smith machine | smith-machine-incline-bench-press | Set the bench to 30 degrees with the bar over your upper chest. / Unhook and lower slowly. / Press up until your arms are almost straight.
machine-chest-press | Machine chest press | chestpress | chest | triceps shoulders | Machine | machine-bench-press | Set the seat so the handles line up with the middle of your chest. / Keep your back and shoulder blades on the pad. / Push forward until your arms are almost straight. / Come back slowly until your hands are beside your chest.
machine-incline-press | Machine incline press | chestpress | chest | shoulders triceps | Machine | incline-chest-press | Set the seat so the handles start at your upper chest. / Press up and forward. / Lower slowly without letting the weights touch.
machine-decline-press | Machine decline press | chestpress | chest | triceps | Machine | decline-chest-press | Sit back with the handles beside your lower chest. / Push down and forward. / Return slowly until your elbows are behind you.
dumbbell-fly | Dumbbell fly | benchfly | chest | shoulders | Dumbbell | dumbbell-flys | Hold the weights over your chest, palms facing each other. / With a slight bend in your elbows, open your arms wide. / Stop when your hands are level with your chest. / Bring them back together as if hugging a tree.
incline-dumbbell-fly | Incline dumbbell fly | benchfly | chest | shoulders | Dumbbell | incline-dumbbell-flys | Set the bench to 30 degrees. / Start with the weights together above your upper chest. / Open your arms wide with a slight elbow bend. / Squeeze your chest to bring them back.
decline-dumbbell-fly | Decline dumbbell fly | benchfly | chest | | Dumbbell | decline-dumbbell-flys | Lock your legs in and lie back. / Open your arms wide with a slight elbow bend. / Bring the weights back together over your lower chest.
bench-cable-fly | Lying cable fly | benchfly | chest | shoulders | Cable | flat-bench-cable-flys | Place a bench between two low pulleys. / Start with the handles together above your chest. / Open your arms until you feel a stretch. / Pull the handles together again.
incline-cable-fly | Incline cable fly | benchfly | chest | shoulders | Cable | incline-cable-flys | Put an incline bench between two low pulleys. / Bring the handles together above your upper chest. / Open slowly and keep your elbows slightly bent.
cable-crossover | Cable crossover fly | fly | chest | shoulders | Cable | cable-crossover | Set both pulleys high and take one step forward. / Lean forward slightly with your arms wide. / Bring your hands down and together in front of you. / Let them open slowly until you feel a stretch.
pec-deck | Pec deck fly | fly | chest | shoulders | Machine | butterfly-machine | Set the seat so your elbows are level with your shoulders. / Keep your back flat on the pad. / Bring the arms together and squeeze for a moment. / Open slowly.
band-crossover | Band crossover | fly | chest | shoulders | Band | crossover-bands | Fix the band behind you at chest height. / Hold the ends with your arms wide. / Bring your hands together in front of your chest. / Open slowly.
push-up | Push-up | pushup | chest | triceps shoulders abs | Bodyweight | push-ups | Put your hands slightly wider than your shoulders. / Make one straight line from head to heels. / Lower until your chest is just above the floor. / Push up until your arms are straight.
decline-push-up | Feet-elevated push-up | pushup | chest | shoulders triceps | Bodyweight | push-up-feet-elevated | Put your feet on a bench and your hands on the floor. / Keep your body straight and your stomach tight. / Lower your chest towards the floor. / Push back up.
close-push-up | Close-grip push-up | pushup | triceps | chest shoulders | Bodyweight | close-triceps-pushup | Put your hands under your chest, close together. / Keep your elbows near your body. / Lower until your chest is just above your hands. / Push up until your arms are straight.
chest-dip | Chest dip | dip | chest | triceps shoulders | Bodyweight | chest-dips | Hold yourself up on the bars with straight arms. / Lean forward slightly. / Lower until your upper arms are level with the floor. / Push back up.
dumbbell-pullover | Dumbbell pullover | pullover | chest | back triceps | Dumbbell | straight-arm-dumbbell-pullover | Lie on a bench and hold one dumbbell above your chest with both hands. / Keep a slight bend in your elbows. / Lower it behind your head until you feel a stretch. / Pull it back over your chest.
barbell-pullover | Barbell pullover | pullover | chest | back triceps | Barbell | bent-arm-pullover | Lie on a bench with the bar above your chest. / Keep your elbows slightly bent and close together. / Lower it behind your head. / Pull it back over your chest.

lat-pulldown | Lat pulldown | pulldown | back | biceps | Cable | pullover-stability-ball-weight | Fix your thighs under the pad and take a wide grip. / Lean back slightly and lift your chest. / Pull the bar to your upper chest with your elbows. / Let it rise slowly until your arms are straight.
underhand-pulldown | Underhand pulldown | pulldown | back | biceps | Cable | underhand-pull-downs | Grip the bar at shoulder width, palms towards you. / Sit tall with your thighs under the pad. / Pull to your upper chest with your elbows close to your body. / Return slowly.
v-bar-pulldown | Close-grip pulldown | pulldown | back | biceps | Cable | v-bar-pull-down | Use the V handle and lean back slightly. / Pull it to the top of your chest. / Squeeze your shoulder blades down and together. / Straighten your arms slowly.
pull-up | Pull-up | pullup | back | biceps forearms | Bodyweight | pull-ups | Hang with your palms facing away, wider than your shoulders. / Pull your shoulder blades down first. / Pull until your chin is over the bar. / Lower until your arms are straight.
wide-pull-up | Wide-grip pull-up | pullup | back | biceps | Bodyweight | wide-grip-chin-up | Take a grip well outside your shoulders. / Pull your chest towards the bar. / Lower slowly to a full hang.
chin-up | Chin-up | pullup | back | biceps | Bodyweight | chin-ups | Hang with your palms facing you, at shoulder width. / Pull until your chin is over the bar. / Lower slowly until your arms are straight.
neutral-pull-up | Neutral-grip pull-up | pullup | back | biceps | Bodyweight | narrow-parallel-grip-chin-ups | Hold the parallel handles, palms facing each other. / Pull your chest towards your hands. / Lower slowly to a full hang.
assisted-pull-up | Assisted pull-up | pullup | back | biceps | Machine | assisted-pull-up | Choose the help you need: more weight makes it easier. / Kneel on the pad and hold the bar. / Pull until your chin is over the bar. / Lower until your arms are straight.
seated-cable-row | Seated cable row | row | back | biceps traps | Cable | seated-cable-rows | Sit with your knees slightly bent and your back straight. / Pull the handle to your stomach. / Squeeze your shoulder blades together. / Straighten your arms without leaning forward.
machine-row | Machine row | row | back | biceps traps | Machine | machine-row | Set the seat so the handles are at chest height. / Keep your chest on the pad. / Pull your elbows back as far as they go. / Return slowly.
inverted-row | Inverted row | row | back | biceps abs | Bodyweight | body-row | Hang under a bar set at waist height with your body straight. / Pull your chest to the bar. / Lower until your arms are straight.
barbell-row | Barbell row | bentrow | back | biceps traps lowerback | Barbell | rear-deltoid-row-barbell | Bend at the hips until your back is close to level with the floor. / Hold the bar with straight arms. / Pull it to your stomach. / Lower without standing up.
underhand-barbell-row | Underhand barbell row | bentrow | back | biceps lowerback | Barbell | reverse-grips-bent-over-barbell-rows | Grip the bar with your palms facing forward. / Bend at the hips and keep your back flat. / Pull the bar to your belly button. / Lower with control.
t-bar-row | T-bar row | bentrow | back | biceps traps lowerback | Machine | t-bar-rows | Stand over the bar with your knees slightly bent and your back flat. / Pull the weight towards your chest. / Squeeze your shoulder blades. / Lower until your arms are straight.
dumbbell-row | One-arm dumbbell row | bentrow one | back | biceps | Dumbbell | rear-deltoid-row-dumbbell | Put one knee and one hand on a bench. / Let the weight hang with a straight arm. / Pull your elbow up towards your hip. / Lower slowly. Do all reps, then change sides.
smith-row | Smith machine row | bentrow | back | biceps lowerback | Smith machine | smith-machine-rear-deltoid-row | Stand close to the bar and bend at the hips. / Keep your back flat. / Pull the bar to your stomach. / Lower until your arms are straight.
straight-arm-pulldown | Straight-arm pulldown | straightarm | back | triceps abs | Cable | straight-arm-push-down | Stand facing a high pulley with straight arms. / Lean forward slightly. / Push the bar down to your thighs in an arc. / Let it rise to eye level.
deadlift | Deadlift | hinge | lowerback | glutes hamstrings traps quads | Barbell | barbell-dead-lifts | Stand with the bar over the middle of your feet. / Push your hips back and grip it. Keep your back flat. / Push the floor away and stand up tall. / Lower it the same way, close to your legs.
dumbbell-deadlift | Dumbbell deadlift | hinge | lowerback | glutes hamstrings | Dumbbell | dumbbell-dead-lifts | Hold the dumbbells in front of your thighs. / Push your hips back and keep your back flat. / Lower them to mid-shin. / Stand up by pushing your hips forward.
smith-deadlift | Smith machine deadlift | hinge | lowerback | glutes hamstrings | Smith machine | smith-machine-dead-lifts | Stand with the bar against your shins. / Keep your back flat and your chest up. / Stand up tall. / Lower with control.
back-extension | Back extension | hinge | lowerback | glutes hamstrings | Machine | hyperextensions | Set the pad just below your hips. / Lower your upper body with a flat back. / Lift until your body is in a straight line. / Don’t bend backwards at the top.
good-morning | Good morning | hinge | hamstrings | lowerback glutes | Barbell | barbell-good-mornings | Rest the bar on your upper back. / Push your hips back with your knees slightly bent. / Lower until your back is almost level with the floor. / Push your hips forward to stand up.
barbell-shrug | Barbell shrug | shrug | traps | forearms | Barbell | barbell-shrugs | Hold the bar in front of your thighs with straight arms. / Lift your shoulders straight up towards your ears. / Hold for a second. / Lower slowly.
dumbbell-shrug | Dumbbell shrug | shrug | traps | forearms | Dumbbell | shoulder-shrugs | Stand tall with a dumbbell at each side. / Lift your shoulders straight up. / Hold for a second, then lower slowly.
cable-shrug | Cable shrug | shrug | traps | forearms | Cable | cable-shoulder-shrugs | Stand close to a low pulley and hold the bar. / Lift your shoulders straight up. / Hold for a second, then lower slowly.
smith-shrug | Smith machine shrug | shrug | traps | forearms | Smith machine | smith-machine-shoulder-shrugs | Hold the bar at your thighs with straight arms. / Lift your shoulders towards your ears. / Hold for a second, then lower slowly.

overhead-press | Overhead press | overhead | shoulders | triceps abs | Barbell | overhead-press | Hold the bar at your collarbone, hands just outside your shoulders. / Squeeze your glutes and stomach. / Press straight up and move your head through. / Lower to your collarbone.
seated-barbell-press | Seated barbell press | overhead | shoulders | triceps | Barbell | barbell-shoulder-press | Sit tall with your back against the pad. / Start with the bar at chin height. / Press up until your arms are straight. / Lower slowly to your chin.
dumbbell-shoulder-press | Dumbbell shoulder press | overhead | shoulders | triceps | Dumbbell | dumbbell-shoulder-press | Hold the dumbbells at ear height, palms forward. / Press up until your arms are straight. / Lower until your upper arms are level with the floor.
machine-shoulder-press | Machine shoulder press | overhead | shoulders | triceps | Machine | seated-shoulder-press-machine | Set the seat so the handles are at ear height. / Keep your back on the pad. / Press up without locking your elbows hard. / Lower slowly.
arnold-press | Arnold press | overhead | shoulders | triceps | Dumbbell | arnold-press | Start with the dumbbells in front of your chin, palms facing you. / Turn your palms forward as you press up. / Turn them back on the way down.
one-arm-shoulder-press | One-arm shoulder press | overhead one | shoulders | triceps abs | Dumbbell | one-arm-dumbbell-shoulder-press | Hold one dumbbell at ear height. / Brace so you don’t lean to the side. / Press up, then lower slowly. / Do all reps, then change arms.
lateral-raise | Lateral raise | raise | shoulders | traps | Dumbbell | lateral-dumbbell-raises | Stand tall with the weights at your sides. / With a slight elbow bend, lift your arms out to the sides. / Stop at shoulder height. / Lower for two seconds.
cable-lateral-raise | Cable lateral raise | raise one | shoulders | traps | Cable | cable-lateral-raise | Stand side-on to a low pulley and hold the handle with your far hand. / Lift your arm out to the side, up to shoulder height. / Lower slowly. / Do all reps, then change arms.
front-raise | Dumbbell front raise | frontraise one | shoulders | chest | Dumbbell | front-dumbbell-raise | Hold the weights in front of your thighs. / Lift one arm forward to shoulder height. / Lower it slowly, then lift the other.
barbell-front-raise | Barbell front raise | frontraise | shoulders | chest | Barbell | front-barbell-raises | Hold the bar in front of your thighs with straight arms. / Lift it forward to shoulder height. / Lower slowly.
cable-front-raise | Cable front raise | frontraise | shoulders | chest | Cable | front-cable-raises | Stand with your back to a low pulley and the cable between your legs. / Lift the handle forward to shoulder height. / Lower slowly.
upright-row | Barbell upright row | uprightrow | shoulders | traps biceps | Barbell | upright-barbell-rows | Hold the bar at shoulder width in front of your thighs. / Pull it up along your body, elbows leading. / Stop when your elbows are level with your shoulders. / Lower slowly.
cable-upright-row | Cable upright row | uprightrow | shoulders | traps biceps | Cable | upright-cable-row | Stand close to a low pulley. / Pull the bar up along your body with your elbows leading. / Stop at chest height, then lower slowly.
dumbbell-upright-row | Dumbbell upright row | uprightrow | shoulders | traps biceps | Dumbbell | dumbbell-upright-rows | Hold the dumbbells in front of your thighs. / Pull them up close to your body. / Stop when your elbows are at shoulder height. / Lower slowly.
reverse-fly | Bent-over reverse fly | rearfly | shoulders | back traps | Dumbbell | lying-rear-lateral-raise | Bend forward until your back is almost level with the floor. / Let the weights hang below you. / Lift your arms out to the sides. / Lower slowly.
head-supported-fly | Head-supported reverse fly | rearfly | shoulders | back traps | Dumbbell | bent-over-rear-deltoid-raise-with-head-on-bench | Bend forward and rest your forehead on a bench. / Lift the weights out to the sides. / Squeeze your shoulder blades. / Lower slowly.
cable-rear-fly | Seated cable reverse fly | rearfly | shoulders | back traps | Cable | seated-rear-lateral-cable-raise | Sit between two low pulleys and lean forward. / Hold the opposite handles. / Lift your arms out to the sides. / Lower slowly.
reverse-pec-deck | Reverse pec deck | reversefly | shoulders | back traps | Machine | reverse-pec-deck | Sit facing the pad with the handles at shoulder height. / Keep your chest on the pad. / Open your arms wide. / Close them slowly.
face-pull | Face pull | reversefly | shoulders | back traps | Cable | face-pull | Set the pulley at face height with a rope. / Step back with your arms straight. / Pull the rope towards your face, hands apart. / Return slowly.
band-pull-apart | Band pull-apart | reversefly | shoulders | back traps | Band | back-flys-exercise-band | Hold the band in front of you at chest height. / Pull your hands apart until the band touches your chest. / Return slowly.

barbell-curl | Barbell curl | curl | biceps | forearms | Barbell | biceps-curls-with-barbell | Stand tall and hold the bar at shoulder width, palms forward. / Keep your elbows at your sides. / Curl the bar up to your shoulders. / Lower until your arms are straight.
ez-bar-curl | EZ-bar curl | curl | biceps | forearms | Barbell | ez-bar-curl-with-barbell | Hold the angled parts of the bar. / Keep your elbows still. / Curl up to your shoulders. / Lower slowly.
wide-barbell-curl | Wide-grip barbell curl | curl | biceps | forearms | Barbell | wide-grip-standing-biceps-curl-with-barbell | Grip the bar wider than your shoulders. / Keep your elbows at your sides. / Curl up, then lower slowly.
drag-curl | Drag curl | curl | biceps | | Barbell | drag-curl-with-barbell | Hold the bar against your thighs. / Pull your elbows back as the bar slides up your body. / Stop at your lower chest. / Lower the same way.
dumbbell-curl | Dumbbell curl | curl | biceps | forearms | Dumbbell | biceps-curl-with-dumbbell | Stand with the weights at your sides, palms forward. / Curl both up to your shoulders. / Keep your elbows still. / Lower until your arms are straight.
alternating-curl | Alternating dumbbell curl | curl one | biceps | forearms | Dumbbell | alternating-biceps-curl-with-dumbbell | Hold a dumbbell at each side. / Curl one up and turn your palm towards your shoulder. / Lower it, then curl the other.
hammer-curl | Hammer curl | curl | biceps | forearms | Dumbbell | biceps-hammer-curl-with-dumbbell | Hold the weights with your palms facing each other. / Curl up without turning your hands. / Lower slowly.
cross-body-curl | Cross-body hammer curl | curl one | biceps | forearms | Dumbbell | cross-body-hammer-curl-with-dumbbell | Hold the weights with your palms facing in. / Curl one across your body towards the other shoulder. / Lower it and change sides.
incline-curl | Incline dumbbell curl | curl | biceps | forearms | Dumbbell | flexor-incline-curls-with-dumbbell | Lie back on a bench set to about 60 degrees. / Let your arms hang straight down. / Curl up without moving your elbows forward. / Lower all the way.
seated-curl | Seated dumbbell curl | curl | biceps | forearms | Dumbbell | seated-biceps-curl-with-dumbbell | Sit tall with the weights at your sides. / Curl up with still elbows. / Lower until your arms are straight.
zottman-curl | Zottman curl | curl | biceps | forearms | Dumbbell | zottman-curl-with-dumbbells | Curl up with your palms facing up. / Turn your palms down at the top. / Lower slowly, then turn them back.
reverse-curl | Reverse curl | curl | forearms | biceps | Dumbbell | biceps-curl-reverse-with-dumbbells | Hold the weights with your palms facing down. / Curl up without moving your elbows. / Lower slowly.
cable-curl | Cable curl | curl | biceps | forearms | Cable | standing-biceps-curl-with-cable | Stand close to a low pulley and hold the bar. / Keep your elbows at your sides. / Curl to your shoulders. / Lower slowly against the pull.
rope-hammer-curl | Rope hammer curl | curl | biceps | forearms | Cable | hammer-curls-with-rope-and-cable | Attach a rope to a low pulley. / Hold it with your palms facing each other. / Curl up and squeeze. / Lower slowly.
one-arm-cable-curl | One-arm cable curl | curl one | biceps | forearms | Cable | standing-one-arm-biceps-curl-with-cable | Hold one handle from a low pulley. / Keep your elbow at your side. / Curl up, then lower slowly. / Do all reps, then change arms.
band-curl | Band curl | curl | biceps | forearms | Band | quick-alternating-biceps-curls-with-band | Stand on the band and hold the ends. / Curl up with still elbows. / Lower slowly against the pull.
preacher-curl | Preacher curl | preacher | biceps | forearms | Barbell | preacher-curl-with-barbell | Set the seat so your armpits rest at the top of the pad. / Start with your arms almost straight. / Curl the bar up to your chin. / Lower slowly and stay in control at the bottom.
dumbbell-preacher-curl | Dumbbell preacher curl | preacher | biceps | forearms | Dumbbell | two-arm-preacher-curl-with-dumbbell | Rest the backs of your arms on the pad. / Curl both weights up. / Lower slowly until your arms are almost straight.
one-arm-preacher-curl | One-arm preacher curl | preacher one | biceps | forearms | Dumbbell | one-arm-preacher-curl-with-dumbbell | Rest one arm on the pad. / Curl the weight towards your shoulder. / Lower slowly. / Do all reps, then change arms.
hammer-preacher-curl | Hammer preacher curl | preacher | biceps | forearms | Dumbbell | preacher-hammer-curl-with-dumbbell | Rest your arms on the pad, palms facing each other. / Curl up without turning your hands. / Lower slowly.
machine-preacher-curl | Machine preacher curl | preacher | biceps | forearms | Machine | preacher-curl-with-machine | Line your elbows up with the machine’s turning point. / Keep your arms flat on the pad. / Curl up and squeeze. / Lower slowly.
cable-preacher-curl | Cable preacher curl | preacher | biceps | forearms | Cable | preacher-curl-with-cable | Put a preacher bench in front of a low pulley. / Curl the bar up to your chin. / Lower slowly against the pull.
machine-curl | Machine curl | preacher | biceps | forearms | Machine | biceps-curl-with-machine | Sit with your arms on the pad and hold the handles. / Curl them towards your shoulders. / Lower until your arms are almost straight.
spider-curl | Spider curl | preacher | biceps | forearms | Barbell | spider-curl-with-barbell | Lean over the upright side of the pad with your arms hanging down. / Curl up without moving your upper arms. / Lower until your arms are straight.
concentration-curl | Concentration curl | preacher one | biceps | forearms | Dumbbell | concentration-curls-with-dumbbell | Sit and rest your elbow against the inside of your thigh. / Curl the weight to your shoulder. / Lower slowly. / Do all reps, then change arms.

triceps-pushdown | Triceps pushdown | pushdown | triceps | | Cable | triceps-pushdown-with-cable | Stand close to a high pulley with your elbows at your sides. / Push the bar down until your arms are straight. / Let it rise until your forearms are just above level.
rope-pushdown | Rope pushdown | pushdown | triceps | | Cable | triceps-pushdown-with-rope-and-cable | Hold the rope with your palms facing each other. / Push down and spread the ends at the bottom. / Let it rise without moving your elbows.
v-bar-pushdown | V-bar pushdown | pushdown | triceps | | Cable | triceps-pushdown-with-v-bar-and-cable | Hold the V bar with your thumbs up. / Push down until your arms are straight. / Rise slowly with still elbows.
reverse-pushdown | Reverse-grip pushdown | pushdown | triceps | forearms | Cable | reverse-grip-triceps-pushdown | Hold the bar with your palms facing up. / Push down until your arms are straight. / Rise slowly with your elbows at your sides.
one-arm-pushdown | One-arm pushdown | pushdown one | triceps | | Cable | one-arm-tricep-extension-with-cable | Hold a single handle at a high pulley. / Push down until your arm is straight. / Rise slowly. / Do all reps, then change arms.
machine-dip | Machine dip | pushdown | triceps | chest shoulders | Machine | tricep-dips | Sit with your back on the pad and hold the handles. / Push down until your arms are straight. / Rise slowly until your elbows are at a right angle.
machine-triceps | Machine triceps extension | machineextension | triceps | | Machine | triceps-extensions-using-machine | Rest your upper arms on the pad. / Push the handles away until your arms are straight. / Return slowly.
triceps-dip | Triceps dip | dip | triceps | chest shoulders | Bodyweight | tricep-dips-using-body-weight | Hold yourself up on the bars with straight arms. / Stay upright, with your elbows close to your body. / Lower until your upper arms are level with the floor. / Push up.
bench-dip | Bench dip | dip | triceps | chest shoulders | Bodyweight | bench-dips | Put your hands on the edge of a bench behind you. / Keep your legs straight in front. / Lower until your elbows are at a right angle. / Push up.
close-grip-bench | Close-grip bench press | press | triceps | chest shoulders | Barbell | close-grip-barbell-bench-press | Grip the bar at shoulder width. / Keep your elbows close to your body. / Lower to your lower chest. / Press up until your arms are straight.
smith-close-grip | Smith close-grip press | press | triceps | chest | Smith machine | smith-machine-close-grip-bench-press | Grip the bar at shoulder width. / Lower to your lower chest with your elbows tucked in. / Press up until your arms are straight.
skull-crusher | Skull crusher | skullcrusher | triceps | | Barbell | lying-triceps-press-with-barbell | Lie down and hold the bar above your chest. / Bend only your elbows and lower it towards your forehead. / Straighten your arms again. / Keep your upper arms still.
dumbbell-skull-crusher | Dumbbell skull crusher | skullcrusher | triceps | | Dumbbell | lying-two-arm-triceps-extension-with-dumbbell | Hold two dumbbells above your chest, palms facing each other. / Lower them beside your head by bending your elbows. / Straighten your arms.
incline-triceps-extension | Incline triceps extension | skullcrusher | triceps | | Barbell | incline-triceps-extension-with-barbell | Lie on an incline bench with the bar above you. / Lower it behind your head by bending your elbows. / Straighten your arms.
lying-cable-extension | Lying cable extension | skullcrusher | triceps | | Cable | lying-triceps-extension-with-cable | Lie with your head towards a low pulley. / Hold the bar above your forehead. / Straighten your arms, then bend them slowly.
overhead-dumbbell-extension | Overhead dumbbell extension | overheadtriceps | triceps | shoulders | Dumbbell | seated-triceps-press-with-dumbbell | Sit and hold one dumbbell above your head with both hands. / Lower it behind your head. / Keep your elbows pointing forward. / Straighten your arms.
one-arm-overhead-extension | One-arm overhead extension | overheadtriceps one | triceps | shoulders | Dumbbell | one-arm-triceps-extension-with-dumbbell | Hold one dumbbell above your head. / Lower it behind your head by bending your elbow. / Straighten your arm. / Do all reps, then change arms.
overhead-barbell-extension | Overhead barbell extension | overheadtriceps | triceps | shoulders | Barbell | standing-overhead-triceps-extension-with-barbell | Hold the bar above your head with a narrow grip. / Lower it behind your head. / Straighten your arms without arching your back.
overhead-cable-extension | Overhead cable extension | overheadtriceps one | triceps | shoulders | Cable | one-arm-low-pulley-triceps-extension-with-cable | Stand with your back to a low pulley. / Hold the handle behind your head. / Straighten your arm above you. / Bend it slowly.
triceps-kickback | Triceps kickback | trikickback one | triceps | shoulders | Dumbbell | triceps-kickback-with-dumbbell | Bend forward and support yourself on a bench. / Hold your upper arm level with your body. / Straighten your arm behind you. / Bend it slowly.

back-squat | Barbell squat | squat | quads | glutes adductors lowerback | Barbell | barbell-squat | Rest the bar on your upper back, feet shoulder width apart. / Brace your stomach and sit down and back. / Go down until your thighs are level with the floor. / Push the floor away and stand up.
front-squat | Front squat | squat | quads | glutes abs | Barbell | front-squat-with-barbell | Rest the bar on the front of your shoulders, elbows high. / Sit straight down and keep your chest up. / Go as low as you can with your heels down. / Stand up.
smith-squat | Smith machine squat | squat | quads | glutes | Smith machine | smith-machine-squats | Rest the bar on your upper back and step slightly forward. / Turn the bar to unhook it. / Sit down until your thighs are level. / Stand up.
hack-squat | Hack squat | squat | quads | glutes | Machine | hack-squat-machine | Lie back with your shoulders under the pads. / Put your feet shoulder width apart. / Lower until your thighs are level with the platform. / Push through your whole foot.
dumbbell-squat | Dumbbell squat | squat | quads | glutes | Dumbbell | squats-using-dumbbells | Hold a dumbbell at each side. / Sit down and back with your chest up. / Go down until your thighs are level. / Stand up tall.
goblet-squat | Goblet squat | squat | quads | glutes abs | Dumbbell | goblet-squat | Hold one dumbbell upright against your chest. / Sit down between your knees. / Keep your chest up and your heels down. / Stand up tall.
sumo-squat | Dumbbell sumo squat | squat | adductors | glutes quads | Dumbbell | pile-squat-with-dumbbell | Take a wide stance with your toes turned out. / Hold one dumbbell between your legs. / Sit straight down. / Stand up and squeeze your glutes.
box-squat | Box squat | squat | quads | glutes | Barbell | squat-to-bench-with-barbell | Stand in front of a bench with the bar on your back. / Sit back until you touch it lightly. / Stay tight and don’t rest. / Stand up.
wide-squat | Wide-stance squat | squat | glutes | adductors quads | Barbell | wide-stance-squat-with-barbell | Stand wider than your shoulders with your toes out. / Push your knees out as you go down. / Stop when your thighs are level. / Stand up.
overhead-squat | Overhead squat | squat | quads | shoulders abs glutes | Barbell | overhead-squat-with-barbell | Hold the bar above your head with a wide grip. / Keep it over the middle of your feet. / Sit down as low as you can hold it. / Stand up.
bodyweight-squat | Bodyweight squat | squat | quads | glutes | Bodyweight | bodyweight-squat | Stand with your feet shoulder width apart. / Reach your arms forward for balance. / Sit down until your thighs are level. / Stand up tall.
leg-press | Leg press | legpress | quads | glutes | Machine | leg-press | Put your feet shoulder width apart in the middle of the plate. / Release the safety and lower slowly. / Stop when your knees are at a right angle. / Push without locking your knees hard.
narrow-leg-press | Narrow leg press | legpress | quads | glutes | Machine | narrow-stance-leg-press | Put your feet close together, low on the plate. / Lower until your knees are at a right angle. / Push through your whole foot.
leg-extension | Leg extension | legextension | quads | | Machine | leg-extensions | Line your knees up with the machine’s turning point. / Put the pad just above your feet. / Straighten your legs and hold for a moment. / Lower slowly.
barbell-lunge | Barbell lunge | lunge | quads | glutes hamstrings | Barbell | barbell-lunges | Rest the bar on your upper back. / Take a long step forward. / Lower until both knees are at a right angle. / Push back to the start.
dumbbell-lunge | Dumbbell lunge | lunge | quads | glutes hamstrings | Dumbbell | dumbbell-lunges | Hold a dumbbell at each side. / Take a long step forward. / Lower your back knee towards the floor. / Push back to the start.
walking-lunge | Walking lunge | lunge | quads | glutes hamstrings | Dumbbell | walking-lunges | Take a long step and lower your back knee. / Push up and step straight into the next one. / Keep your body upright. / Walk past the camera, side-on.
reverse-lunge | Reverse lunge | lunge | glutes | quads hamstrings | Dumbbell | rear-lunges-with-dumbbell | Step back instead of forward. / Lower until both knees are at a right angle. / Push through your front foot to stand up.
bulgarian-split-squat | Bulgarian split squat | lunge | quads | glutes hamstrings | Barbell | one-leg-squat-with-barbell | Rest your back foot on a bench behind you. / Lower until your front thigh is level with the floor. / Push up through your front foot. / Do all reps, then change legs.
side-lunge | Side lunge | lunge | adductors | quads glutes | Barbell | side-squats-with-barbell | Take a very wide stance. / Bend one knee and keep the other leg straight. / Push back to the middle and change sides.
step-up | Dumbbell step-up | lunge | quads | glutes | Dumbbell | step-ups-with-dumbbells | Put one whole foot on a bench. / Push through it to step up. / Lower slowly with the same leg. / Do all reps, then change legs.
barbell-step-up | Barbell step-up | lunge | quads | glutes | Barbell | step-ups-with-barbell | Rest the bar on your upper back. / Step onto the bench with one foot. / Stand up tall, then step down slowly.
lying-leg-curl | Lying leg curl | legcurl | hamstrings | calves | Machine | lying-leg-curl-machine | Lie face down with the pad just above your heels. / Keep your hips pressed down. / Curl your heels towards your glutes. / Lower for two seconds.
seated-leg-curl | Seated leg curl | seatedcurl | hamstrings | calves | Machine | seated-leg-curl | Line your knees up with the machine’s turning point. / Lock the thigh pad down. / Pull your heels under the seat. / Return slowly.
standing-leg-curl | Standing leg curl | legcurl one | hamstrings | calves | Machine | standing-leg-curls | Stand facing the machine with the pad behind your ankle. / Curl your heel towards your glutes. / Lower slowly. / Do all reps, then change legs.
romanian-deadlift | Romanian deadlift | hinge | hamstrings | glutes lowerback | Barbell | romanian-dead-lift | Start standing with the bar at your thighs. / Push your hips back with your knees slightly bent. / Lower the bar along your legs until you feel a stretch. / Push your hips forward to stand up.
hip-thrust | Barbell hip thrust | thrust | glutes | hamstrings | Barbell | hip-thrust | Rest your upper back on a bench with the bar across your hips. / Put your feet flat, knees bent. / Push your hips up until your body is level. / Lower with control.
glute-bridge | Glute bridge | thrust | glutes | hamstrings | Bodyweight | bridging | Lie on your back with your knees bent. / Push your hips up and squeeze your glutes. / Lower slowly without resting on the floor.
cable-kickback | Cable glute kickback | kickback | glutes | hamstrings | Cable | one-legged-cable-kickback | Fix the strap around one ankle and hold the machine. / Push your leg straight back. / Stop before your lower back bends. / Return slowly. Do all reps, then change legs.
hip-abduction | Hip abduction machine | abduction | glutes | | Machine | thigh-abductor | Sit back with the pads on the outside of your knees. / Push your legs apart. / Hold for a moment. / Close slowly.
hip-adduction | Hip adduction machine | adduction | adductors | | Machine | thigh-adductor | Sit back with the pads on the inside of your knees. / Squeeze your legs together. / Hold for a moment. / Open slowly.
kettlebell-swing | Kettlebell swing | hinge | glutes | hamstrings lowerback | Kettlebell | kettlebell-swing | Stand with the kettlebell on the floor in front of you. / Swing it back between your legs with a flat back. / Snap your hips forward so it floats to chest height. / Let it swing back.
standing-calf-raise | Standing calf raise | calf | calves | | Machine | standing-calf-raises-using-machine | Put the balls of your feet on the step. / Let your heels drop. / Rise as high as you can and hold for a second. / Lower slowly.
barbell-calf-raise | Barbell calf raise | calf | calves | | Barbell | standing-barbell-calf-raise | Rest the bar on your upper back. / Rise onto the balls of your feet. / Hold for a second, then lower slowly.
donkey-calf-raise | Donkey calf raise | calf | calves | | Bodyweight | donkey-calf-raises | Bend forward and hold on to something firm. / Let your heels drop off a step. / Rise as high as you can. / Lower slowly.
seated-calf-raise | Seated calf raise | seatedcalf | calves | | Machine | seated-calf-raise-using-machine | Put the pad on your knees and the balls of your feet on the step. / Let your heels drop. / Push up as high as you can. / Lower slowly.
barbell-seated-calf | Seated barbell calf raise | seatedcalf | calves | | Barbell | seated-calf-raise-with-barbell | Sit with a bar across your thighs and your toes on a plate. / Lift your heels as high as you can. / Lower slowly.

crunch | Crunch | crunch | abs | | Bodyweight | crunches | Lie on your back with your knees bent. / Curl your shoulders off the floor. / Keep your lower back down. / Lower slowly.
decline-crunch | Decline crunch | crunch | abs | obliques | Bodyweight | decline-crunch | Hook your feet under the pads. / Curl up towards your knees. / Lower slowly without lying all the way back.
ball-crunch | Stability ball crunch | crunch | abs | obliques | Bodyweight | stability-ball-abdominal-crunch | Lie back with the ball under your lower back. / Curl your shoulders up. / Lower until you feel a stretch.
cross-crunch | Cross-body crunch | crunch | obliques | abs | Bodyweight | cross-body-crunch | Lie down with one ankle on the other knee. / Bring your opposite elbow towards that knee. / Lower slowly. / Do all reps, then change sides.
cable-crunch | Cable crunch | cablecrunch | abs | obliques | Cable | seated-ab-crunch-with-cable | Hold the rope beside your head, facing away from or towards the machine. / Curl your ribs towards your hips. / Return slowly without using your arms.
hanging-leg-raise | Hanging leg raise | legraise | abs | obliques forearms | Bodyweight | hanging-leg-raise | Hang from a bar with straight arms. / Lift your legs until they are level with the floor. / Lower slowly without swinging.
lying-leg-raise | Lying leg raise | legraise | abs | | Bodyweight | flat-bench-leg-raises | Lie flat with your hands beside you. / Lift your straight legs up. / Lower them slowly, and stop before your back lifts.
reverse-crunch | Reverse crunch | legraise | abs | | Bodyweight | bent-knee-hip-raise | Lie down with your knees bent. / Pull your knees to your chest and lift your hips. / Lower slowly.
ab-rollout | Ab rollout | rollout | abs | shoulders back | Barbell | ab-rollout-on-knees-with-barbell | Kneel with your hands on the bar or wheel. / Roll forward with a tight stomach. / Go as far as you can without your hips sagging. / Pull yourself back.
side-bend | Dumbbell side bend | sidebend | obliques | abs | Dumbbell | side-bend-with-dumbbell | Hold one dumbbell at your side. / Bend straight towards it. / Pull yourself up past the middle. / Do all reps, then change sides.
`;

const ALL = (TABLE + MORE).trim().split('\n').filter(Boolean).map(line => {
  const [id, name, movement, muscle, others, gear, art, steps] = line.split('|').map(part => part.trim());
  const [kind, ...marks] = movement.split(' ');
  // Dumbbell presses are usually pushed up from the chest first, while a barbell starts with straight arms.
  return { id, name, movement: kind, sided: marks.includes('one'), without: marks.filter(mark => mark.startsWith('no:')).map(mark => mark.slice(3)), area: marks.includes('full') ? 'full' : kind === 'cardio' ? 'cardio' : muscle, startsFar: kind === 'press' && gear === 'Dumbbell', muscle, others: others ? others.split(' ') : [], gear, art, steps: steps.split(' / ') };
});

const ORDER = Object.keys(AREAS);
/** In the order of the headings, and as in the tables within each. */
export const EXERCISES = [...ALL].sort((a, b) => ORDER.indexOf(a.area) - ORDER.indexOf(b.area));

const BY_ID = new Map(EXERCISES.map(exercise => [exercise.id, exercise]));
/** Names from before the library existed, so old sets keep working. */
const OLD = { squat: 'back-squat', pushup: 'push-up', curl: 'dumbbell-curl', press: 'dumbbell-shoulder-press', lunge: 'dumbbell-lunge' };
export const exercise = id => BY_ID.get(id) ?? BY_ID.get(OLD[id]) ?? null;

export const withMovement = movement => ALL.filter(item => item.movement === movement);

/** What people type, and what it means here. */
const WORDS = {
  flies: 'fly', flys: 'fly', flyes: 'fly', flye: 'fly', butterfly: 'pec', dumbell: 'dumbbell', dumbel: 'dumbbell', db: 'dumbbell', bb: 'barbell', kb: 'kettlebell',
  rdl: 'romanian', ohp: 'overhead', lats: 'lat', pecs: 'chest', delts: 'shoulder', bis: 'biceps', bicep: 'biceps', tris: 'triceps', tricep: 'triceps', quad: 'quads',
  hams: 'hamstrings', hamstring: 'hamstrings', glute: 'glute', bum: 'glutes', butt: 'glutes', calf: 'cal', calves: 'cal', stomach: 'abs', core: 'abs', legs: 'leg', skullcrusher: 'skull', skullcrushers: 'skull',
  ohs: 'overhead squat', running: 'treadmill', run: 'treadmill', bike: 'bike', spinning: 'bike', rower: 'rowing', skipping: 'rope', planks: 'plank', trx: 'inverted', hyperextension: 'back extension', hyperextensions: 'back extension', stairmaster: 'stair', crosstrainer: 'elliptical', assault: 'air',
  pulldowns: 'pulldown', pullup: 'pull up', pullups: 'pull up', pushup: 'push up', pushups: 'push up', chinup: 'chin up', situp: 'crunch', situps: 'crunch', military: 'overhead', bench: 'bench', split: 'split', rows: 'row',
};

/** Finds exercises by name, muscle or equipment, in any word order. */
export function search(text, { muscle = '', gear = '' } = {}) {
  const words = text.toLowerCase().split(/[\s-]+/).filter(Boolean).flatMap(word => (WORDS[word] ?? word).split(' '));
  const matches = EXERCISES.filter(item => {
    if (muscle && item.area !== muscle && !(item.muscle === muscle && item.area !== 'cardio')) return false;
    if (gear && item.gear !== gear) return false;
    const all = [item.name, MUSCLES[item.muscle], AREAS[item.area], item.gear, ...item.others.map(m => MUSCLES[m])].join(' ').toLowerCase().replaceAll('-', ' ');
    return words.every(word => all.includes(word) || (word.length > 3 && word.endsWith('s') && all.includes(word.slice(0, -1))));
  });
  // Names that start with what was typed come first.
  const rank = item => words.length && item.name.toLowerCase().startsWith(words[0]) ? 0 : words.every(word => item.name.toLowerCase().includes(word)) ? 1 : 2;
  return words.length ? matches.sort((a, b) => rank(a) - rank(b)) : matches;
}
