/* Static content: activity types, exercises, yoga links, meditation scripts. Edit freely. */
/* block: true marks time you've set aside (not tracked or scored). */
const TYPES = {
  cycle:        { name: 'Cycle',        color: '#1459d9', on: '#fff',    mins: 60 },
  tennis:       { name: 'Tennis',       color: '#82cdf5', on: '#06263d', mins: 60 },
  calisthenics: { name: 'Calisthenics', color: '#ff7a64', on: '#2f0903', mins: 30 },
  yoga:         { name: 'Yoga',         color: '#bca6ff', on: '#1d0f4a', mins: 20 },
  meditation:   { name: 'Meditation',   color: '#4b43a8', on: '#fff', mins: 10 },
  other:        { name: 'Other',        color: '#a8509c', on: '#fff', mins: 30 },
  work:         { name: 'Work',         color: '#62779b', mins: 480, block: true },
  social:       { name: 'Social',       color: '#e0609b', mins: 120, block: true },
  busy:         { name: 'Busy',         color: '#8f9bb0', mins: 60,  block: true }
};
const ACTIVITIES = Object.keys(TYPES).filter(k => !TYPES[k].block);

const FOCUS = { full: 'Full body', fat: 'Fat burn', upper: 'Upper body', legs: 'Legs', core: 'Stomach', glutes: 'Glutes' };
const LEVELS = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };

/* ex(id, name, focus areas, level, kind, amount, anim, steps, extras)
   kind: 'reps' (amount = beginner reps) or 'time' (hold / continuous). jump = high impact. side = do both sides. */
const ex = (id, name, areas, level, kind, amount, anim, steps, extra = {}) =>
  ({ id, name, areas, level, kind, amount, anim, steps, ...extra });

const EXERCISES = [
  ex('march','March on the spot',['fat','legs'],1,'time',0,'march',['Stand tall, ribs over hips.','Lift one knee to a comfortable height, swinging the opposite arm.','Alternate at a brisk, steady pace.'],{warm:true}),
  ex('armcircle','Arm circles',['upper'],1,'time',0,'armcircle',['Stand with arms out to the sides.','Draw small circles, slowly getting bigger.','Reverse direction halfway through.'],{warm:true}),
  ex('goodmorning','Good mornings',['glutes','legs'],1,'reps',10,'hinge',['Feet hip-width, hands behind your head, knees soft.','Push hips back and tip your chest forward with a flat back.','Squeeze your glutes to stand up.'],{warm:true}),
  ex('jacks','Jumping jacks',['fat','full'],1,'reps',20,'jacks',['Start with feet together, arms by your sides.','Jump feet wide as arms go overhead.','Jump back. Land softly on the balls of your feet.'],{jump:true}),
  ex('stepjack','Step jacks',['fat','full'],1,'reps',20,'stepjack',['Step one foot out to the side as both arms reach overhead.','Step back in and lower your arms.','Alternate sides.']),
  ex('highknees','High knees',['fat','legs','core'],2,'time',0,'highknees',['Run on the spot.','Drive knees to hip height.','Stay on the balls of your feet and pump your arms.'],{jump:true}),
  ex('climbers','Mountain climbers',['fat','core','upper'],2,'reps',20,'climbers',['Start in a high plank, hands under shoulders.','Drive one knee toward your chest.','Switch legs quickly, keeping hips level.']),
  ex('burpee','Burpees',['fat','full','legs'],3,'reps',6,'burpee',['From standing, crouch and place hands on the floor.','Jump or step back to a plank.','Return your feet to your hands.','Stand and jump with arms overhead.'],{jump:true}),
  ex('squat','Squats',['legs','glutes','full'],1,'reps',12,'squat',['Feet shoulder-width, toes slightly out.','Sit hips back and down, chest up, knees tracking over toes.','Press through your whole foot to stand.']),
  ex('jumpsquat','Jump squats',['legs','glutes','fat'],3,'reps',8,'jumpsquat',['Lower into a squat.','Drive up into a jump.','Land softly and sink straight into the next rep.'],{jump:true}),
  ex('lunge','Reverse lunges',['legs','glutes'],1,'reps',8,'lunge',['Stand tall.','Step one foot back and lower until both knees bend to about 90°.','Push through the front heel to return.'],{side:true}),
  ex('wallsit','Wall sit',['legs'],1,'time',0,'wallsit',['Lean your back against a wall.','Slide down until knees are bent, as far as 90°.','Hold, weight in your heels, and breathe.']),
  ex('calf','Calf raises',['legs'],1,'reps',15,'calf',['Stand tall, holding a wall if needed.','Rise onto the balls of your feet.','Pause, then lower slowly.']),
  ex('bridge','Glute bridge',['glutes','core','legs'],1,'reps',12,'bridge',['Lie on your back, knees bent, feet flat near your hips.','Press through your heels and lift hips until shoulders to knees form a line.','Squeeze, then lower with control.']),
  ex('slbridge','Single-leg bridge',['glutes','legs','core'],2,'reps',8,'slbridge',['Set up as for a glute bridge.','Extend one leg.','Lift and lower your hips on the other leg, keeping them level.'],{side:true}),
  ex('kickback','Donkey kicks',['glutes'],1,'reps',12,'kickback',['On hands and knees.','Keeping the knee bent, lift one foot toward the ceiling.','Stop before your lower back arches, then lower.'],{side:true}),
  ex('hydrant','Fire hydrants',['glutes'],1,'reps',12,'hydrant',['On hands and knees.','Lift one bent knee out to the side.','Keep your hips square and lower slowly.'],{side:true}),
  ex('wallpush','Wall push-ups',['upper'],1,'reps',12,'wallpush',['Hands on a wall at shoulder height, feet back.','Bend elbows to bring your chest to the wall.','Press away, body in one straight line.']),
  ex('kneepush','Knee push-ups',['upper','core'],1,'reps',8,'kneepush',['Hands under shoulders, knees on the floor.','Lower your chest with a straight line from head to knees.','Press back up.']),
  ex('pushup','Push-ups',['upper','core','full'],2,'reps',8,'pushup',['High plank, hands slightly wider than shoulders.','Lower your chest toward the floor, elbows about 45° from your body.','Press up without letting hips sag.']),
  ex('pike','Pike push-ups',['upper'],3,'reps',6,'pike',['From a plank, walk feet in so hips are high.','Bend elbows to lower the top of your head toward the floor.','Press back up.']),
  ex('dips','Chair dips',['upper'],2,'reps',8,'dips',['Hands on the edge of a sturdy chair that will not slide.','Walk feet forward, hips just off the seat.','Bend elbows to lower, then press up.']),
  ex('shouldertap','Plank shoulder taps',['upper','core'],2,'reps',16,'shouldertap',['High plank, feet wide.','Lift one hand to tap the opposite shoulder.','Alternate, keeping hips still.']),
  ex('plank','Plank',['core','full'],1,'time',0,'plank',['Forearms on the floor, elbows under shoulders.','Straight line from head to heels (knees down to make it easier).','Brace your stomach and breathe.']),
  ex('crunch','Crunches',['core'],1,'reps',12,'crunch',['Lie on your back, knees bent.','Curl your shoulders off the floor, chin off chest.','Lower slowly. Do not pull on your neck.']),
  ex('deadbug','Dead bug',['core'],1,'reps',10,'deadbug',['Lie on your back, arms up, knees over hips.','Lower the opposite arm and leg toward the floor.','Return and switch. Keep your lower back down.']),
  ex('bicycle','Bicycle crunches',['core','fat'],2,'reps',16,'bicycle',['Lie back, hands by your ears, legs raised.','Bring one knee in as you rotate the opposite shoulder toward it.','Alternate smoothly.']),
  ex('legraise','Leg raises',['core'],2,'reps',8,'legraise',['Lie flat, hands by your sides.','Raise straight legs toward vertical.','Lower slowly, stopping before your back arches.']),
  ex('situp','Sit-ups',['core'],1,'reps',10,'situp',['Lie on your back, knees bent, feet flat.','Cross your arms on your chest or reach toward your knees.','Brace your stomach and curl all the way up.','Lower slowly, one vertebra at a time.']),
  ex('superman','Superman',['glutes','upper','core'],1,'reps',10,'superman',['Lie face down, arms extended.','Lift arms, chest and legs a few centimetres.','Hold a moment, then lower.']),
  ex('quadst','Standing quad stretch',['legs'],1,'time',0,'quadst',['Hold a wall if needed.','Bend one knee and hold the foot behind you.','Knees together; swap sides halfway.'],{cool:true}),
  ex('forwardfold','Forward fold',['legs','glutes'],1,'time',0,'fold',['Hinge forward from the hips, knees soft.','Let your head and arms hang.','Breathe slowly.'],{cool:true}),
  ex('childpose',"Child's pose",['upper','core'],1,'time',0,'child',['Kneel and sit hips back toward heels.','Reach arms forward and rest your forehead down.','Breathe into your back.'],{cool:true}),
  ex('cobra','Cobra stretch',['core'],1,'time',0,'cobra',['Lie face down, hands under shoulders.','Gently press your chest up, hips on the floor.','Relax your shoulders and breathe.'],{cool:true})
];

/* id = plays inside the app (found by web search). Others open a search of Adriene's channel. */
const ywa = q => 'https://www.youtube.com/@yogawithadriene/search?query=' + encodeURIComponent(q);
const vid = (name, tag, mins, id) => ({ name, tag, mins, id, url: 'https://www.youtube.com/watch?v=' + id });
const YOGA = [
  vid('Yoga for complete beginners', 'Beginner', 20, 'v7AYKMP6rOE'),
  vid('7 minute bedtime yoga', 'Evening', 7, 'LI9upn4t9n8'),
  vid('Yoga for cyclists', 'Cycling', null, 'YWzRE1BiAvw'),
  vid('Neck and shoulder relief', 'Tennis', null, 'SedzswEwpPw'),
  vid('Lower back pain', 'Back', null, 'XeXz8fIZDCE'),
  vid('Hips and core vinyasa', 'Strength', null, 'dcqW72d5JjI'),
  { name: 'Morning yoga', tag: 'Morning', url: ywa('morning yoga') },
  { name: 'Yoga for tennis', tag: 'Tennis', url: ywa('yoga for tennis') },
  { name: 'Hips', tag: 'Cycling', url: ywa('yoga for hips') },
  { name: 'Core', tag: 'Strength', url: ywa('yoga for core') },
  { name: 'Full body stretch', tag: 'Back', url: ywa('full body stretch') },
  { name: 'Bedtime', tag: 'Evening', url: ywa('bedtime yoga') }
];
/* Web address of your published copy (for example https://you.github.io/glowup/).
   Only the iPhone app build needs it, to play YouTube videos. */
const HOSTED_URL = '';

const MED_VIDEOS = [
  { name: 'Yoga With Adriene meditations', url: ywa('meditation') },
  { name: 'Search: 5 minute guided meditation', url: 'https://www.youtube.com/results?search_query=5+minute+guided+meditation' },
  { name: 'Search: 10 minute guided meditation', url: 'https://www.youtube.com/results?search_query=10+minute+guided+meditation' },
  { name: 'Search: 20 minute guided meditation', url: 'https://www.youtube.com/results?search_query=20+minute+guided+meditation' }
];

/* Guided scripts: [fraction of session, line] */
const SCRIPTS = {
  breath: { name: 'Breath awareness', lines: [
    [0,'Settle into a comfortable seat. Let your eyes close, or soften your gaze.'],
    [.06,'Take a slow breath in through your nose, and let it go.'],
    [.14,'Let your breathing find its own rhythm. Notice where you feel it most.'],
    [.28,'Count each breath out, from one to ten, then begin again.'],
    [.45,'If your mind has wandered, that is normal. Gently come back to the breath.'],
    [.65,'Soften your forehead, your jaw, and your shoulders.'],
    [.8,'Stay with this breath. Just this one.'],
    [.92,'Begin to notice the sounds around you. Move your fingers and toes.'],
    [.98,'When you are ready, open your eyes.']] },
  scan: { name: 'Body scan', lines: [
    [0,'Lie down or sit comfortably, and close your eyes.'],
    [.07,'Bring your attention to your feet. Notice, then relax them.'],
    [.18,'Move up into your calves and knees. Let them be heavy.'],
    [.3,'Notice your thighs and hips. Release any holding.'],
    [.42,'Feel your stomach rise and fall.'],
    [.54,'Relax your chest and your upper back.'],
    [.65,'Let your hands, arms and shoulders soften.'],
    [.76,'Unclench your jaw. Smooth your forehead.'],
    [.86,'Sense your whole body at once, breathing.'],
    [.96,'Gently wake your body and open your eyes.']] },
  gratitude: { name: 'Gratitude', lines: [
    [0,'Sit comfortably and take three slow breaths.'],
    [.12,'Bring to mind one thing your body let you do recently.'],
    [.3,'Think of a person you are glad to have in your life.'],
    [.5,'Recall a small moment today or yesterday that felt good.'],
    [.7,'Offer yourself some credit for showing up.'],
    [.86,'Choose one intention to carry with you.'],
    [.96,'Take a deeper breath, and open your eyes.']] }
};
