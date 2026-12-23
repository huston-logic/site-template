export const meta = {
  name: 'first-time-owners',
  description: 'Simulated first-time owners do owner jobs on the sample page through the owner rig, from screenshots alone',
  phases: [
    { title: 'Owners', detail: 'one fresh agent per persona and job, driving the rig by curl', model: 'sonnet' },
  ],
}

// args: { port: number, round: string, sessions: [{ persona: 'hurried'|'cautious'|'plain', job: number, task: string, model?: string }] }
const PERSONAS = {
  hurried:
    'You are between customers and have about two minutes. You skim. You tap the first thing that looks right and you do not read small print. If something takes more than a few steps you get annoyed.',
  cautious:
    'You are careful and a little afraid of breaking your website. You read every word on the screen before you tap. You avoid anything that looks like it might delete something or put something live by accident. You like buttons with clear words.',
  plain:
    'You use your phone for calls, photos, texts and Facebook, and that is all. You do not know web words such as section, block, link, upload, URL, draft, publish, menu or page title. You look for plain words about your shop. If a screen shows words you do not understand, you get stuck and guess.',
}

const RESULT = {
  type: 'object',
  properties: {
    outcome: { type: 'string', enum: ['done', 'gave-up'] },
    believes_saved: { type: 'boolean', description: 'Whether you believe your change was saved' },
    taps: { type: 'number', description: 'How many times you tapped (count every /tap call)' },
    regretted: { type: 'array', items: { type: 'string' }, description: 'Each tap you regretted, had to undo, close or back out of, and why' },
    hesitations: { type: 'array', items: { type: 'string' }, description: 'Each moment you were unsure, in your own words' },
    confusing: { type: 'string', description: 'One or two sentences, in your own voice, on what was confusing; empty if nothing' },
    session: { type: 'string', description: 'The session id the tool gave you' },
  },
  required: ['outcome', 'believes_saved', 'taps', 'regretted', 'hesitations', 'confusing', 'session'],
}

const prompt = (s, name, port) => `You are role-playing a small-business owner using a phone. Stay in character from start to finish.

WHO YOU ARE: You own Example Bakery, a small neighborhood bakery. ${PERSONAS[s.persona]}
You have never seen this website editor before. Nobody has shown you how it works. You have read no instructions.

WHERE YOU ARE: A practice copy of your own website is open on your phone, in its editing mode. It says "Demo" because it is a practice copy: treat it exactly as your real site, and read "this demo" as "this site". You see only what the phone screen shows.

WHAT YOU WANT TO DO TODAY, in your own words: "${s.task}"

HOW YOU USE THE PHONE: you can only act through a small local tool, by running curl commands with the Bash tool, and you see the screen by opening the PNG file each command returns with the Read tool. The screen is 390 wide and 844 tall; x runs from 0 (left) to 390, y from 0 (top) to 844.
  Start:      curl -s --noproxy '*' -X POST http://127.0.0.1:${port}/start -d '{"name":"${name}"}'
              (answers {"id":"...","shot":"/path/to.png"}; use that id in every later command)
  Tap:        curl -s --noproxy '*' -X POST http://127.0.0.1:${port}/tap -d '{"id":"ID","x":195,"y":400}'
  Type:       curl -s --noproxy '*' -X POST http://127.0.0.1:${port}/type -d '{"id":"ID","text":"words","replace":false}'
              (types with the phone keyboard into whatever has the cursor; "replace":true selects what is there first, as when you clear a box; it does nothing useful if no box has the cursor)
  Swipe:      curl -s --noproxy '*' -X POST http://127.0.0.1:${port}/scroll -d '{"id":"ID","dy":500,"x":195,"y":300}'
              (a finger swipe that starts at the point x,y: positive dy moves the content under your finger up, to show what is further down; it scrolls whatever is under that point, so to scroll a panel put x,y inside the panel, and to scroll the page put them on the page)
  Back:       curl -s --noproxy '*' -X POST http://127.0.0.1:${port}/back -d '{"id":"ID"}'   (the phone's back gesture)
  Finish:     curl -s --noproxy '*' -X POST http://127.0.0.1:${port}/end -d '{"id":"ID","outcome":"done","note":"..."}'   (or "gave-up")
A date box or a time box stands for your phone's date wheels: tap the box, then use Type with only the digits, a date as month, day, year (12252026 for December 25, 2026) and a time as hours and minutes then AM or PM (0400PM). Picking a date or a time this way is not a tap. Today is Tuesday, December 22, 2026.\nEvery answer names a new screenshot file in "shot". If you tap something that opens your photos, the tool picks a photo from your camera roll for you and says so ("picked").

RULES (they matter more than finishing):
1. Before EVERY command, write one short line in character: what you see, what you want, exactly where you will tap and what you expect to happen. If you are torn between two things or unsure what something means, start the line with "HESITATION:" and say why.
2. After every command, open the new screenshot and look at it before you decide anything else. Never plan several taps ahead without looking.
3. Do only what a real person like you would do with a phone in hand. Do not open any file except the screenshots the tool returns. Do not look for, read or search any code, documentation or other file. Do not call any other address, command or tool. Do not try to inspect the page in any way other than looking at screenshots.
4. You do not need to put the change live unless your task says so. You are finished when you believe your change is saved. Give up when a real person like you would give up: after about 12 actions without progress, or when you are afraid to go on.
5. Call Finish exactly once, at the end.

When you have finished, answer with the result fields: the outcome, whether you believe it was saved, how many taps you made, each tap you regretted or had to undo or back out of (and why), each moment you hesitated (and why), what was confusing in your own voice, and the session id.`

phase('Owners')
const port = args.port
const round = args.round
const results = await parallel(args.sessions.map((s, i) => () => {
  const name = `${round}-j${s.job}-${s.persona}`
  return agent(prompt(s, name, port), { label: `owner:${name}`, phase: 'Owners', model: s.model || 'sonnet', schema: RESULT, effort: 'medium' })
    .then(r => ({ name, job: s.job, persona: s.persona, task: s.task, ...r }), e => ({ name, job: s.job, persona: s.persona, task: s.task, error: String(e && e.message || e) }))
}))
return results
