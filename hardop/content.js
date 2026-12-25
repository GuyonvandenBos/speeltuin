/* All words in the app. Skills: c = courage, w = warmth, s = spark, p = presence. */
const SKILLS = {
  c: { name: "Courage", who: "Bolt", line: "Doing it while nervous" },
  w: { name: "Warmth", who: "Mello", line: "Making people feel at ease" },
  s: { name: "Spark", who: "Flo", line: "Showing interest, playfully" },
  p: { name: "Presence", who: "Tor", line: "Taking up your space" },
};

/* Quests: [id, level 1-5, skill, title, tip] */
const QUESTS = [
  ["q01", 1, "p", "Walk one street with your head up and your phone in your pocket", "Look at the buildings, not the pavement. Notice three things you never saw before."],
  ["q02", 1, "w", "Say thank you to someone and look at them while you say it", "A cashier, a bus driver, a colleague. One second of eye contact is enough."],
  ["q03", 1, "w", "Smile at one person you pass", "A small one counts. If they don't smile back, they were probably thinking about dinner."],
  ["q04", 1, "c", "Send a message to someone you haven't spoken to in a month", "\"This made me think of you\" is a complete message."],
  ["q05", 1, "p", "Say good morning first, three times", "To anyone. Going first is the whole exercise."],
  ["q06", 1, "p", "Order something without rehearsing it in your head", "If you stumble, just finish the sentence. The coffee arrives either way."],
  ["q07", 1, "c", "Use someone's name when you greet them", "\"Hi Sam\" lands very differently from \"hi\"."],
  ["q08", 1, "w", "Hold a door for someone and say something short", "\"Go ahead\" is plenty."],
  ["q09", 1, "p", "Spend five minutes in a café or on a bench without your phone", "Feeling a bit exposed is the point. Let it be there and look around."],
  ["q10", 1, "c", "Send a voice message instead of a text", "One take. No deleting."],
  ["q11", 1, "s", "Hold friendly eye contact with someone one second longer than usual", "Then smile and look away calmly. If they look uncomfortable, leave it there."],
  ["q12", 1, "w", "React out loud to something a colleague, classmate or friend says", "\"Wait, really?\" keeps a conversation alive better than a nod."],

  ["q13", 2, "c", "Ask someone in a shop where to find something", "Even if you could find it yourself."],
  ["q14", 2, "w", "Give one honest compliment about something a person chose", "Their jacket, their playlist, the way they explained something. Choices are safer than bodies."],
  ["q15", 2, "w", "Ask a cashier or barista how their day is going, and wait for the answer", "The waiting is the part most people skip."],
  ["q16", 2, "w", "Ask someone a follow-up question about something they told you earlier", "\"How did that exam go?\" It shows you listened."],
  ["q17", 2, "c", "Ask a stranger for a small recommendation", "\"Have you tried anything good here?\" works in most places that sell food."],
  ["q18", 2, "p", "Speak a little louder than feels natural in one conversation", "It probably sounds normal to everyone else."],
  ["q19", 2, "p", "Leave a two-second pause before you answer a question", "It feels like an hour. It looks like thinking."],
  ["q20", 2, "c", "Make a phone call you would normally replace with an app or email", "Write down your first sentence only. The rest will follow."],
  ["q21", 2, "s", "Tell someone what you like about talking with them", "Keep it small and true: \"You always make me laugh.\""],
  ["q22", 2, "p", "Go one conversation without saying sorry for something that needs no sorry", "Try \"thanks for waiting\" where you'd say \"sorry I'm late\"."],
  ["q23", 2, "c", "Tell someone about a small thing you got wrong today", "Say it lightly and move on. Watch how little happens."],
  ["q24", 2, "w", "Introduce yourself to someone you see often but never speak to", "\"I see you here all the time, I'm …\" is a perfectly normal sentence."],

  ["q25", 3, "c", "Start a short chat with a stranger about something you can both see", "The queue, the weather, their dog. Two sentences is a chat."],
  ["q26", 3, "c", "Ask one question in a group, class or meeting", "Ask it early. It only gets heavier while you wait."],
  ["q27", 3, "p", "Say what you actually want when someone asks \"what shall we do?\"", "No \"I don't mind\". Name one thing."],
  ["q28", 3, "w", "Keep a conversation going for five minutes using mostly questions", "Pick up a word they used and ask about that."],
  ["q29", 3, "w", "Invite someone to join you for a coffee, lunch or a walk", "Give a day and a place. \"Sometime\" rarely happens."],
  ["q30", 3, "s", "Give a compliment to someone you find interesting, then carry on with your day", "Nothing needs to come of it. Say it, smile, go."],
  ["q31", 3, "p", "Disagree with something small, out loud and kindly", "\"I see it differently\" and then one reason."],
  ["q32", 3, "c", "Ask for a table, seat or spot you'd actually prefer", "\"Could we sit by the window?\" The worst answer is no."],
  ["q33", 3, "p", "Tell a one-minute story to two or more people", "Start in the middle: \"So I'm standing there, soaking wet …\""],
  ["q34", 3, "c", "Eat lunch or have a drink somewhere on your own", "Sit where you can see the room."],
  ["q35", 3, "s", "Ask someone you like a question that isn't small talk", "\"What have you been excited about lately?\" is a good one."],
  ["q36", 3, "w", "Bring someone quiet into a group conversation", "\"What do you think, Noor?\" You know how much that helps."],

  ["q37", 4, "p", "Say no to a request without giving more than one reason", "\"I can't this week.\" Then stop talking."],
  ["q38", 4, "c", "Go to an event, class or club where you know nobody", "Give yourself twenty minutes. After that you're free to leave."],
  ["q39", 4, "p", "Share an idea in a meeting or group before anyone asks you", "Start with \"I have an idea\", not \"this might be stupid\"."],
  ["q40", 4, "c", "Ask for something you expect to be refused", "A small discount, an extra day, a swap. You're practising hearing no."],
  ["q41", 4, "w", "Walk up to a group of two or more and join in", "Listen for a minute, then react to the last thing said."],
  ["q42", 4, "s", "Tell someone you'd like to see them again", "\"I had a good time. Want to do this again next week?\""],
  ["q43", 4, "p", "Return a dish, order or product that isn't right", "Friendly and plain: \"This isn't what I ordered, could you check?\""],
  ["q44", 4, "w", "Tell someone what they mean to you", "One specific memory beats five big words."],
  ["q45", 4, "c", "Ask someone for honest feedback on something you made or did", "Only reply with \"thank you\" and one question."],
  ["q46", 4, "s", "Ask someone for their number or handle, once and relaxed", "\"I'd like to keep talking, can I give you my number?\" Offering yours keeps it easy for them. Any no is a full answer."],

  ["q47", 5, "p", "Speak for two minutes in front of a group", "A toast, an update, a presentation. Know your first and last sentence by heart."],
  ["q48", 5, "s", "Ask someone on a date, and call it a date", "Clear is kind. They get to answer the real question."],
  ["q49", 5, "p", "Have the conversation you've been putting off", "Open with why it matters to you: \"I want to talk about this because …\""],
  ["q50", 5, "c", "Do something mildly silly in public on purpose", "Sing along in the street, wear the odd hat. Count how many people really look."],
  ["q51", 5, "w", "Organise something and invite at least three people", "Dinner, a game, a walk. Send the invitation today."],
  ["q52", 5, "p", "Ask for more: money, responsibility or better terms", "Say the number or the request, then stay quiet."],
  ["q53", 5, "c", "Volunteer to go first", "Karaoke, an exercise, introductions. The first one sets the bar, so it can't be too low."],
  ["q54", 5, "w", "Start conversations with three strangers in one day", "Short ones are fine. The third is usually easier than the first."],
].map(([id, lvl, k, title, tip]) => ({ id, lvl, k, title, tip }));

/* Courses. Lesson: [title, background, cast, cards, question, options(first is right), why]
   Card: [text, moods, speech?] */
const COURSES = [
  { id: "a", k: "c", title: "Why you go quiet", chapters: [
    { title: "What is going on", lessons: [
      ["They're busy with themselves", "office", ["bolt", "mello", "tor"], [
        ["You drop your keys in a quiet waiting room. It's so loud that you're sure everyone will talk about it at dinner.", ["worry", "calm", "calm"]],
        ["Researchers once had students walk into a room in an embarrassing T-shirt. The students guessed about half the room had noticed it. In reality it was about a quarter.", ["shy", "calm", "calm"]],
        ["We're the main character in our own head, so we assume we are in everyone else's too. They're busy with their own shirt.", ["happy", "shy", "shy"], "Did I lock my bike?"],
      ], "You trip over a word while telling a story. What is most likely?", ["Most people hardly register it", "Everyone will remember it tomorrow", "They think less of you now"], "People notice far less than we feel they do. This is called the spotlight effect."],
      ["Your alarm is just loud", "street", ["bolt"], [
        ["Fast heart, warm face, dry mouth. Your body is getting ready for something that matters.", ["worry"]],
        ["The alarm can't tell a bear from a birthday speech. It rings for both. Ringing doesn't mean danger.", ["worry"], "BEAR! Or karaoke?"],
        ["You don't have to switch it off before you act. You can say hello with a racing heart. Almost everyone does at times.", ["happy"]],
      ], "Your heart races just before you speak up. What helps most?", ["Speak anyway and let it race", "Wait until you feel completely calm", "Take it as a sign to stay quiet"], "Waiting for calm usually means waiting forever. The nerves tend to come down once you've started."],
      ["The trick that backfires", "cafe", ["bolt", "mello"], [
        ["Rehearsing sentences. Staring at your phone. Standing near the exit. These are little tricks to feel safe.", ["shy", "calm"]],
        ["They work for a minute. But afterwards your brain says: \"Lucky we had the phone.\" It never learns that you'd have been fine.", ["worry", "calm"]],
        ["Therapists call them safety behaviours. Dropping just one is often enough to make a normal chat count as real practice.", ["happy", "happy"], "Phone's in my bag."],
      ], "Which of these is a safety behaviour?", ["Planning every sentence before you say it", "Asking someone about their weekend", "Laughing at a joke you find funny"], "It feels like preparing, but it keeps your attention on yourself instead of the other person."],
    ], mission: ["Drop one safety trick", "Pick the trick you use most: your phone, rehearsing, standing at the edge. Have one conversation without it."] },
    { title: "How to stop", lessons: [
      ["Look outward", "park", ["bolt", "flo"], [
        ["When you're nervous, your attention turns inward. How do I look? What are my hands doing?", ["worry", "calm"]],
        ["It's like filming yourself while trying to dance. No wonder it goes stiff.", ["shy", "calm"]],
        ["Give your attention a job outside you. What colour are their eyes? What are they excited about? What word do they keep using?", ["happy", "talk"], "And then the duck came BACK"],
      ], "You notice you're watching yourself mid-chat. What now?", ["Get curious about one detail of the other person", "Try harder to look relaxed", "Check your posture again"], "Attention is limited. Whatever you give to them, you can't spend on worrying."],
      ["Guess, then check", "street", ["bolt", "tor"], [
        ["Fear makes predictions: \"She'll think I'm weird.\" It says them so firmly that they sound like facts.", ["worry", "calm"]],
        ["So treat them as guesses. Before you do something scary, write down what you think will happen.", ["calm", "calm"]],
        ["Then do it and compare. The gap between the guess and reality is what teaches your brain something new.", ["happy", "happy"], "Huh. She just smiled."],
      ], "Why write down your prediction first?", ["So you can see afterwards how it differed from reality", "So you can prepare for the worst", "To convince yourself not to be nervous"], "That's why every quest here asks for your guess first. Without it, your memory quietly edits the result."],
      ["Small steps, often", "park", ["bolt"], [
        ["You don't learn to swim by being thrown into the sea. You also don't learn it by reading about water.", ["calm"]],
        ["Choose something that makes you a little nervous, about a four or five out of ten. Do it. Then do it again somewhere else.", ["talk"], "A five. I can do a five."],
        ["Variety matters. Ask one barista a question and you've learned about one barista. Ask ten people and you've learned about people.", ["happy"]],
      ], "Which plan will probably help you most?", ["A small challenge on most days, in different places", "One enormous challenge once a year", "Reading more until you feel ready"], "Regular, varied practice gives your brain many examples that things usually turn out fine."],
    ], mission: ["Test one prediction", "Think of a small thing you avoid because of what people might think. Write your guess, do it, and compare."] },
  ]},
  { id: "b", k: "w", title: "Good conversations", chapters: [
    { title: "Getting started", lessons: [
      ["The first line barely matters", "cafe", ["mello", "tor"], [
        ["You're looking for the perfect opening line. The moment passes, and you say nothing.", ["shy", "calm"]],
        ["But an opening line only has one job: to show you're open to talking. \"Busy today, isn't it?\" does that job.", ["talk", "calm"], "Busy today, isn't it?"],
        ["Look at what you share: the place, the wait, the weather, the reason you're both here. Say what you see.", ["happy", "happy"]],
      ], "You're both waiting for a delayed train. A good opener?", ["\"Do you know how long they said it would be?\"", "A clever joke you prepared at home", "Nothing, unless it's brilliant"], "Plain and shared beats clever. It's easy to answer, and that's what a stranger needs."],
      ["Strangers like it more than you think", "street", ["mello", "bolt"], [
        ["Most people on a train sit in silence and assume everyone else prefers it.", ["calm", "calm"]],
        ["In studies near Chicago, commuters were asked to talk to a stranger. Others predicted that would be the least pleasant ride. Those who did it had the most pleasant one.", ["talk", "happy"], "Is that book any good?"],
        ["Someone has to go first, and nearly everybody is waiting for the other. Short answers or headphones on? Then let them be, no harm done.", ["happy", "happy"]],
      ], "Someone answers in one word and looks back at their phone. You …", ["Smile and leave them to it", "Keep asking until they open up", "Decide you're bad at this"], "It says something about their moment, not about you. Reading the signal and stepping back is a social skill too."],
      ["Ask the second question", "cafe", ["mello", "flo"], [
        ["\"How was your weekend?\" \"Good, went climbing.\" \"Nice.\" And there it ends.", ["calm", "calm"]],
        ["The second question is where it gets interesting. \"Climbing! How did you get into that?\"", ["talk", "happy"], "How did you get into that?"],
        ["Studies of real conversations found that people who ask more questions, and follow-ups most of all, are liked better.", ["happy", "talk"]],
      ], "\"I just moved here from Ghent.\" The best follow-up?", ["\"What made you choose this city?\"", "\"Cool. I'm from here.\"", "\"And what do you do for work?\""], "It builds on what they just said. A new topic, however polite, tells them you've moved on."],
    ], mission: ["Three follow-ups", "In one conversation today, ask three questions that build on something the other person just said."] },
    { title: "Keeping it going", lessons: [
      ["Give them something to hold", "home", ["mello", "bolt"], [
        ["Only asking questions can start to feel like an interview.", ["talk", "shy"]],
        ["So give something too. Not \"fine\", but \"fine, I finally fixed my bike and got oil on everything\".", ["happy", "happy"], "There's oil on the cat."],
        ["One small detail gives the other person three things to ask about. It's a gift, not bragging.", ["happy", "talk"]],
      ], "\"What do you do?\" Which answer gives most to hold on to?", ["\"I'm a nurse. Mostly nights, so I know every vending machine\"", "\"I'm a nurse\"", "\"Oh, nothing interesting\""], "A detail opens a door. \"Nothing interesting\" politely closes it."],
      ["Silence is not an emergency", "park", ["mello", "tor"], [
        ["A gap falls. Your head starts shouting: say something, anything!", ["worry", "calm"]],
        ["To the other person it's often just a breath. Many gaps feel far longer from the inside.", ["calm", "calm"]],
        ["Look around, breathe, and go back to something from earlier: \"You mentioned your sister, is she still in Spain?\"", ["talk", "happy"], "So, your sister …"],
      ], "A silence falls. A good first move?", ["Take a breath, then return to something they said before", "Fill it as fast as you can", "Apologise for being awkward"], "Pointing at the awkwardness is usually what creates it. Earlier topics are a free supply."],
      ["Leave while it's good", "party", ["mello", "flo", "tor"], [
        ["You want to go, but you don't know how. So you inch backwards towards the snacks.", ["shy", "talk", "calm"]],
        ["You only need three parts: something nice, that you're going, and goodbye.", ["calm", "calm", "calm"]],
        ["\"I really liked hearing about your trip. I'm going to say hi to Tim. See you later!\" No excuse required.", ["talk", "happy", "happy"], "Enjoy your evening!"],
      ], "Which goodbye works best?", ["\"Great talking to you, I'm going to grab some food. See you!\"", "\"Sorry, sorry, I'm probably boring you\"", "Slipping away when they look elsewhere"], "Warm, clear and short. And research on the liking gap suggests they probably liked you more than you think."],
    ], mission: ["Start it and end it", "Begin a conversation yourself today, and be the one who ends it with a warm, clear goodbye."] },
  ]},
  { id: "d", k: "s", title: "Dating without the panic", chapters: [
    { title: "Showing interest", lessons: [
      ["Interest, not performance", "cafe", ["flo", "tor"], [
        ["Many people treat a date like an audition. Be funny. Be impressive. Don't spill.", ["worry", "calm"]],
        ["But you're not on stage. You're two people finding out if you enjoy each other. You're choosing too.", ["calm", "happy"]],
        ["Swap \"do they like me?\" for \"do I like how I feel around them?\" That question makes you curious instead of tense.", ["happy", "happy"], "Wait, you collect maps?"],
      ], "Halfway through a date you're worrying about how you come across. Try …", ["Asking yourself what you're curious about in them", "Telling your most impressive story", "Going through your list of topics"], "Curiosity gives your attention somewhere to go, and it's pleasant to be around."],
      ["Compliments that land", "park", ["flo", "bolt"], [
        ["\"You're hot\" puts someone on the spot. It asks for a reaction and says little about them.", ["shy", "worry"]],
        ["Better: something they chose or did. Their taste, their laugh at the wrong moment, how they talk about their work.", ["talk", "happy"], "I love how you tell that."],
        ["Say it once, mean it, and carry on. A compliment isn't a payment. They owe you nothing for it.", ["happy", "happy"]],
      ], "Which compliment is most likely to feel good?", ["\"You light up when you talk about your garden\"", "\"You're way too pretty to be single\"", "\"You're not like other people\""], "Specific and about them, with nobody else being put down."],
      ["Reading the signs", "party", ["flo", "mello"], [
        ["Turning towards you, asking questions back, staying when they could leave: those are good signs.", ["happy", "happy"]],
        ["Short answers, looking around, stepping back, \"I have to …\": those are signs to ease off.", ["calm", "shy"]],
        ["Not sure? Then it isn't a yes. Give space, or simply ask. Asking is attractive because it's safe.", ["talk", "happy"], "Want to keep talking, or join the others?"],
      ], "They're friendly, but step back and give short answers. You …", ["Give space and wrap up kindly", "Move closer so they can hear you", "Try a bolder joke"], "Friendly isn't the same as interested. Respecting that quickly makes you someone people feel safe with."],
    ], mission: ["One true compliment", "Give someone a compliment on something they chose or did. Expect nothing back and carry on with your day."] },
    { title: "Asking and hearing", lessons: [
      ["Ask clearly", "street", ["flo", "tor"], [
        ["\"We should hang out sometime\" is safe, because nobody can say no. Nobody can really say yes either.", ["shy", "calm"]],
        ["Try: what, when, and that you like them. \"I like talking to you. Drink on Thursday?\"", ["talk", "happy"], "Drink on Thursday?"],
        ["It takes ten seconds of courage and saves you weeks of guessing.", ["happy", "happy"]],
      ], "Which invitation is clearest?", ["\"I'd like to take you out. Are you free on Friday?\"", "\"Maybe we could do something someday, or not\"", "\"What are you doing the rest of your life?\""], "They know what you're asking and can answer honestly. That's fair to you both."],
      ["No is an answer, not a verdict", "park", ["flo", "bolt"], [
        ["It stings. That's allowed. Wanting something and not getting it hurts a little.", ["worry", "calm"]],
        ["But a no covers one person, one moment and one question. It isn't a review of you as a human being.", ["calm", "calm"]],
        ["\"No worries, thanks for being honest. Have a good evening!\" And you walk away as someone who dared to ask.", ["talk", "happy"], "Thanks for being honest!"],
      ], "They say: \"That's sweet, but no.\" You say …", ["\"No worries, thanks for being honest\"", "\"Why not?\"", "\"Give me one chance, you'll see\""], "A no needs no explanation, and asking again makes it unpleasant. Taking it well is the real win."],
      ["The first date is just an hour", "cafe", ["flo", "mello"], [
        ["Pick something short with an easy ending: coffee, a walk, a market. Public place, own transport.", ["calm", "calm"]],
        ["Bring one real question and one small story. You won't need more.", ["talk", "happy"], "What's your most useless talent?"],
        ["Liked it? Say so the same day. Didn't? Say that kindly too. Vanishing leaves people guessing.", ["happy", "happy"]],
      ], "You had a nice time but don't want a second date. You …", ["Send a short, kind and clear message", "Stop replying", "Say you're busy until they give up"], "\"I enjoyed meeting you, but I didn't feel a romantic click. Wishing you well!\" Two sentences, no guessing."],
    ], mission: ["Say what you'd like", "Tell someone clearly that you'd like to spend time with them. It can be a date or a friend. Name a day."] },
  ]},
  { id: "e", k: "p", title: "Being taken seriously", chapters: [
    { title: "Body and voice", lessons: [
      ["Take your space", "office", ["tor", "bolt"], [
        ["Nervous bodies fold up: shoulders in, arms crossed, eyes down.", ["shy", "calm"]],
        ["You don't need a superhero pose. Both feet on the floor, shoulders loose, hands where people can see them.", ["calm", "calm"]],
        ["Stillness reads as calm. Pick one place to stand and actually stand there.", ["happy", "happy"], "I live here now."],
      ], "What makes you look at ease most easily?", ["Feet planted, shoulders loose, hands visible", "Chest pushed out as far as it goes", "Moving constantly so you look energetic"], "Comfortable beats powerful. If it feels like acting, it tends to look like it as well."],
      ["Slow down, land it", "stage", ["tor"], [
        ["Nerves speed you up, and at the end of the sentence your voice disappears.", ["worry"]],
        ["Finish your sentence. Let the last word have just as much volume as the first. Then pause.", ["talk"], "And that is my plan."],
        ["The pause isn't empty. It's when the other person takes in what you said.", ["happy"]],
      ], "You're talking too fast. The simplest fix?", ["Pause at the end of each sentence", "Stretch out every word", "Leave out half of what you wanted to say"], "Pauses slow you down without making you sound strange. Try it in Practice and listen back."],
      ["Drop the small print", "office", ["tor", "mello"], [
        ["\"Sorry, this might be stupid, I just thought maybe …\" By then your idea has already shrunk.", ["shy", "calm"]],
        ["Say the same thing without the packaging: \"I have an idea. Let's move the deadline.\"", ["talk", "happy"], "I have an idea."],
        ["Doubt is fine when it's real. \"I'm not sure about the number\" is honest. \"Sorry for asking\" is only a habit.", ["happy", "happy"]],
      ], "Which version stands strongest, and stays friendly?", ["\"Could you send it by Friday?\"", "\"Sorry, would you maybe possibly have time?\"", "\"Send it. Friday.\""], "Friendly and direct go together fine. You don't have to choose."],
    ], mission: ["No small print", "Ask for something or share an idea today without sorry, just or maybe in front of it."] },
    { title: "Standing your ground", lessons: [
      ["A no that stays a no", "office", ["tor", "flo"], [
        ["You want to say no, so you give five reasons. Each reason is something to argue with.", ["worry", "talk"]],
        ["One is enough. \"I can't take this on this week.\" Then be quiet, even if it itches.", ["talk", "calm"], "I can't this week."],
        ["You can be warm and still not move: \"I get that it's urgent. I still can't.\"", ["happy", "calm"]],
      ], "They push: \"Come on, it'll only take five minutes.\"", ["\"I understand, but I can't today\"", "\"Okay, fine\"", "\"You always do this to me\""], "Repeating yourself calmly is allowed. You don't need a better reason the second time."],
      ["Disagree and stay friends", "home", ["tor", "bolt"], [
        ["Agreeing with everything feels safe, but then nobody finds out what you think.", ["shy", "talk"]],
        ["Show first that you got their point, then give yours. \"You want it quick, I get that. I'd still test it first.\"", ["talk", "calm"], "I see it differently."],
        ["Talk about the idea, not the person. And \"you've changed my mind\" is a strong sentence too.", ["happy", "happy"]],
      ], "A colleague proposes a plan you doubt. You say …", ["\"I like the goal. I'm worried about the timing, can I say why?\"", "\"Yeah, great\" and complain later", "\"That's never going to work\""], "You take the idea seriously and still say what you see."],
      ["Going first", "stage", ["tor", "mello", "flo"], [
        ["In a meeting, a long wait makes your sentence heavier and heavier. By the end it weighs a ton.", ["worry", "calm", "calm"]],
        ["So say something small in the first few minutes. A question, a yes, a \"good point\". Your voice is in the room now.", ["talk", "calm", "happy"], "Quick question."],
        ["After that you aren't breaking a silence any more. You're just joining back in.", ["happy", "happy", "happy"]],
      ], "You find meetings scary. The best plan?", ["Say something small early on", "Save it all for one perfect contribution", "Send an email afterwards"], "The first time is the hardest, so make it early and make it small."],
    ], mission: ["Speak early", "In your next group, class or meeting, say something within the first five minutes."] },
  ]},
];
/* Flat list with stable ids: a1-1 = course a, chapter 1, lesson 1. a1-m = its mission. */
for (const c of COURSES) c.chapters.forEach((ch, i) => {
  ch.lessons = ch.lessons.map(([title, bg, cast, cards, q, opts, why], j) => ({ id: `${c.id}${i + 1}-${j + 1}`, k: c.k, title, bg, cast, cards, q, opts, why }));
  ch.mission = { id: `${c.id}${i + 1}-m`, k: c.k, lvl: 3, title: ch.mission[0], tip: ch.mission[1], mission: true };
});
const LESSONS = COURSES.flatMap(c => c.chapters.flatMap(h => h.lessons));
const MISSIONS = COURSES.flatMap(c => c.chapters.map(h => h.mission));

/* Talk prompts */
const PROMPTS = {
  Everyday: ["Something I changed my mind about", "The best meal I had this month", "A place I'd move to tomorrow", "What my ideal Sunday looks like", "A small thing that always cheers me up", "Something I'm looking forward to", "The most useful thing I own", "What I'd tell my younger self"],
  Stories: ["A time everything went wrong", "The best surprise I ever got", "A stranger I still remember", "My worst haircut", "A time I got completely lost", "Something I did that scared me", "The day I met my best friend", "A lie I told as a child"],
  Opinions: ["Something everyone loves and I don't", "A rule I'd scrap", "Is it ever good to lie?", "What makes someone a good friend", "Why my favourite film deserves more fans", "Phones at the dinner table", "Is it better to plan or to improvise?", "What school should have taught me"],
  Work: ["Introduce yourself to a new team", "Explain your work or study to a ten-year-old", "Something I'm proud of having made", "Why you should hire me", "A mistake I learned from", "Give an update on what you did this week", "Convince your team to try something new", "Ask for a raise"],
  Dating: ["What I'm like when I'm comfortable", "My most useless talent", "What a great first date looks like", "Something I could talk about for hours", "What I value most in someone", "The nicest thing someone did for me"],
  Silly: ["Sell me the nearest object", "Why pigeons are secretly in charge", "The rules of a sport you've just invented", "Give an award speech for doing the dishes", "Explain the internet to a medieval farmer", "Defend pineapple on pizza, or attack it"],
};

/* Chats. Turn: [their line or null, options]. Option: [text, points 0-2, their reaction, feedback] */
const CHATS = [
  { id: "x1", k: "p", title: "The late request", who: "Daniel, your manager", bg: "office", goal: "It's 16:50 and you have plans tonight. Say no without falling out.", turns: [
    ["Can you still send me the report tonight?", [
      ["I can't tonight. You'll have it tomorrow at 11.", 2, "Hmm. I was hoping for tonight.", "Clear no, and a clear alternative. He knows where he stands."],
      ["Sorry, sorry, it's just that I sort of have a thing …", 0, "What kind of thing? Can it wait?", "Vague reasons invite questions. You don't owe him the details."],
      ["No.", 1, "Okay … when will I have it, then?", "Clear, but he's left hanging. One line about when helps you both."]]],
    ["It really is quite urgent.", [
      ["I get that. Which part do you need first? I can do that at 9.", 2, "The numbers. If I have those at 9, I'm fine.", "You take the urgency seriously without giving up your evening."],
      ["Fine, I'll cancel my plans.", 0, "Oh, you don't have to cancel … but if you could, great.", "He asked twice and you folded. Next time he'll ask twice again."],
      ["Everything is always urgent with you.", 0, "That's not fair, I'm only asking.", "Perhaps true, but now you're talking about him instead of the report."]]],
    ["So the numbers at 9 tomorrow, can I count on that?", [
      ["Yes. Numbers at 9, the full report at 11.", 2, "Perfect. Enjoy your evening!", "Repeating the deal in one line prevents confusion, and ends the discussion."],
      ["I'll try, but I can't promise anything, sorry.", 0, "Hm. I do need to know for sure.", "If you can do it, say yes. If you can't, name a time you can."],
      ["Yep.", 1, "Good. And the rest?", "Fine, but the rest of the report is still open."]]],
  ], own: "Write your own no to someone who asks for something you can't do.", model: "I can't take that on today. I can look at it tomorrow morning, does that work?", checks: ["The no is in the first sentence", "One reason at most", "No sorry", "An alternative, if I want to give one"] },
  { id: "x2", k: "w", title: "The kitchen party", who: "Lotte, a friend of a friend", bg: "party", goal: "You know nobody here. Turn a hello into a conversation.", turns: [
    ["Hey! How do you know Tim?", [
      ["We used to work together. He once set the toaster on fire twice in a week.", 2, "Haha, twice? That's so Tim.", "A real answer with a small story. She has something to react to."],
      ["From work.", 1, "Ah, okay, nice.", "Fine, but there's nothing to hold on to. Add one detail."],
      ["I don't really, I hardly know anyone here, it's a bit awkward.", 1, "Oh no! Well, now you know me.", "Honest, and she's kind about it. But she has to do all the work now."]]],
    ["I know him from climbing, actually.", [
      ["Climbing! How did you get into that?", 2, "A friend dragged me along. I was terrified for the first month.", "You picked up the word she offered. That's a follow-up question."],
      ["Oh cool. I play tennis.", 0, "Oh, nice.", "You moved it to yourself before asking anything about her."],
      ["Isn't that dangerous?", 1, "Not really, you're on a rope. Well, mostly.", "It's a question, but it can sound like a judgement. Curiosity lands better."]]],
    ["I still get scared at the top sometimes.", [
      ["What do you do when that happens?", 2, "I count to three, swear, and carry on. Come along sometime!", "She shared something personal and you stayed with it. That's how an invitation happens."],
      ["You just have to not look down.", 0, "Haha, yeah, thanks, I'll remember that.", "Advice nobody asked for. A question would have kept her talking."],
      ["I'd be scared too.", 1, "Honestly, everyone is. Nobody admits it.", "Kind and human. With a question after it, you'd be flying."]]],
  ], own: "Someone says: \"I just got back from Portugal.\" Write a reply that keeps it going.", model: "Portugal! I've never been. What surprised you most about it?", checks: ["I picked up something they said", "There's a question that isn't yes or no", "I gave a little of myself"] },
  { id: "x3", k: "s", title: "Asking them out", who: "Robin, from your evening class", bg: "cafe", goal: "You've been talking after class for weeks. Ask clearly, and take the answer well.", turns: [
    ["That was a fun class! I completely failed, though.", [
      ["Your bowl did look like a hat. I liked it, though.", 2, "Haha, it is a hat now. I'm wearing it home.", "Light teasing with warmth in it. You're joking with, not at."],
      ["No, no, it was really perfect!", 1, "You're sweet. It fell over twice.", "Kind, but not quite true. Robin was joking, so you can join in."],
      ["Yeah, it was pretty bad.", 0, "Oh. Well, yes.", "Without a wink, this just sounds harsh."]]],
    ["Anyway, I'm heading for my bike.", [
      ["Before you go: I like talking to you. Shall we get a drink on Thursday?", 2, "Oh! That's nice of you to ask.", "What, when and why. Robin knows exactly what you mean."],
      ["We should hang out sometime.", 1, "Sure, sometime!", "Friendly, but \"sometime\" isn't a day. You still don't know anything."],
      ["Okay, bye!", 0, "Bye! See you next week!", "Safe. And next week you'll be standing here with the same question."]]],
    ["To be honest, I'm seeing someone. But I do like our chats!", [
      ["Thanks for telling me. I like them too. See you next week!", 2, "See you next week! And bring your own hat.", "You asked, heard no, and it's still good between you. That's the skill."],
      ["Oh God, sorry, forget I said anything.", 1, "No, it was sweet, really!", "Nothing to be sorry for. You asked kindly."],
      ["Is it serious, though?", 0, "Um … yes. I'm going to go.", "This was a no. Pushing on makes the next class uncomfortable for Robin."]]],
  ], own: "Write how you'd ask someone out. What, when, and that you like them.", model: "I enjoy talking to you. Would you like to go for a walk on Sunday, just the two of us?", checks: ["It says what and when", "It's clear that I like them", "They can easily say no"] },
  { id: "x4", k: "c", title: "Wrong order", who: "The waiter", bg: "cafe", goal: "You ordered vegetarian. There's chicken on your plate.", turns: [
    ["Here you go! Is everything all right?", [
      ["Not quite: I ordered the vegetarian one, and this has chicken.", 2, "Oh! Let me check that for you.", "Friendly, to the point, no drama."],
      ["Yes, lovely, thanks.", 0, "Great! Enjoy … you're looking at it a bit strangely, though?", "You're paying for something you can't eat, to avoid ten seconds of discomfort."],
      ["Sorry, I'm so sorry, I think I maybe said it wrong?", 1, "No problem, what did you order?", "You raised it, well done. But the mistake wasn't yours, so drop the sorry."]]],
    ["I have the chicken written down here. Are you sure?", [
      ["Yes, I'm sure. Could you change it, please?", 2, "Of course. It'll be about ten minutes.", "Calm, sure, and a clear request."],
      ["Oh, then it must be my fault, leave it.", 0, "No, no, if you don't eat chicken I'll change it.", "You knew what you ordered. A notepad doesn't change that."],
      ["Then you wrote it down wrong.", 1, "Could be. I'll change it.", "Probably right, but who's to blame doesn't matter. The food does."]]],
    ["Would you like something else while you wait?", [
      ["Some bread would be great, thank you.", 2, "Coming up! And sorry about the mix-up.", "Someone offers, you accept. That's allowed."],
      ["No, no, I've been enough trouble.", 0, "You're no trouble at all, honestly.", "You weren't trouble. You ordered dinner."],
      ["No thanks, I'm fine.", 2, "All right. It'll be here soon!", "Also completely fine, if you really don't want anything."]]],
  ], own: "Your coffee is cold. What do you say?", model: "Hi, my coffee is cold. Could I have a hot one, please?", checks: ["I say what's wrong", "I say what I'd like", "Friendly, without sorry"] },
  { id: "x5", k: "p", title: "Your idea in the meeting", who: "Priya, team lead", bg: "office", goal: "You have an idea. Get it on the table and keep it there.", turns: [
    ["Right, any other ideas before we move on?", [
      ["Yes, I have one. What if we test it with ten customers first?", 2, "Interesting. Why ten?", "You claim the space first, then give the idea in one sentence."],
      ["This is probably stupid, but maybe we could sort of test it?", 1, "Test what, exactly?", "Good idea, bad wrapping. You reviewed it before she could."],
      ["(Say nothing and tell a colleague afterwards)", 0, "No? … Wait, you look like you're thinking about something.", "This time she noticed. Usually the moment just passes."]]],
    ["Won't that cost us a whole week?", [
      ["About three days. And we'd hear early on if it doesn't work.", 2, "Three days, that's doable.", "You answer the question and return to why it's worth it."],
      ["Oh, right, never mind then.", 0, "No, wait, I was only asking.", "A question isn't a rejection. She's thinking along."],
      ["No, it won't.", 1, "Okay … how long, then?", "Firm, but she needs a number to agree with you."]]],
    ["Mark says: isn't that what I suggested last week?", [
      ["It builds on that, Mark. What's new is testing with customers first.", 2, "Good. Will you two work it out together?", "You give him credit and still keep your own part clear."],
      ["Yes, sorry, it was Mark's idea.", 0, "Oh, okay. Mark, will you take it on?", "And there goes your idea, with someone else."],
      ["No, that was something completely different!", 1, "Let's not argue about it. What's the difference?", "Understandable, but name the difference and skip the fight."]]],
  ], own: "Write one sentence to put an idea on the table.", model: "I have an idea: let's start with the hardest part, so we know early whether it works.", checks: ["It starts strong", "The idea fits in one sentence", "One reason why", "No \"maybe\" or \"just\""] },
  { id: "x6", k: "w", title: "The awkward silence", who: "Joris, a new colleague", bg: "office", goal: "Two people, one coffee machine that takes forever.", turns: [
    ["…", [
      ["This machine takes its job very seriously.", 2, "Haha, it's been thinking for a minute now.", "Say what you both see. It doesn't need to be more than that."],
      ["(Take out your phone)", 0, "(Joris takes out his phone as well.)", "Now two people are pretending to read something."],
      ["So. Awkward, huh?", 1, "Haha. Er, yes, a little.", "Naming it can work with a wink, but it often makes the silence bigger."]]],
    ["I'm new here, by the way. Joris.", [
      ["Welcome! I'm on the second floor. How's your first week been?", 2, "Good! Lots of names. I've forgotten all of them.", "You give something and ask something."],
      ["Hi.", 0, "Hi. … So.", "He just opened a door. Walk through it with your name and a question."],
      ["Ah, new! Where did you work before?", 1, "At a small firm in Utrecht. Very different.", "A good question. Your name would have been nice too."]]],
    ["I still haven't found the canteen, either.", [
      ["I'm going at half past twelve. Want to come along?", 2, "Yes, please! See you then.", "One concrete invitation, and his first week just got better."],
      ["It's on the ground floor, past the lifts.", 1, "Thanks, I'll have a look!", "Helpful. But he may have been hinting at something."],
      ["You're not missing much.", 1, "Haha, good to know.", "A nice joke. Add \"but come with us\" and it's gold."]]],
  ], own: "You're in a lift with someone you vaguely know. Write your first sentence.", model: "Hey, we keep running into each other here! How's your week going?", checks: ["It's about something we share", "It's easy to answer", "It isn't trying to be brilliant"] },
  { id: "x7", k: "c", title: "Making the call", who: "The dentist's assistant", bg: "home", goal: "You've postponed this phone call for three weeks.", turns: [
    ["Good morning, dental practice, how can I help?", [
      ["Good morning, I'd like to make an appointment for a check-up.", 2, "Of course! What's your name?", "One sentence with what you want. She does the rest."],
      ["Hi, um, sorry, am I calling at a bad time?", 1, "Not at all, go ahead!", "She's there to answer the phone. You're not a disturbance."],
      ["(Hang up)", 0, "(The phone rings. It's them.) Hello, did we just get cut off?", "Your heart is pounding now and you still have no appointment. Good news: here's your second chance."]]],
    ["When was your last check-up?", [
      ["Quite a while ago, about three years.", 2, "No problem, then we'll plan a bit more time.", "Honest and plain. She hears this every day."],
      ["Oh God, it's terrible, I'm so ashamed.", 1, "Don't be, you're really not the only one.", "She's kind, but you didn't need to put yourself down."],
      ["Last year, I think.", 0, "Hm, I can see 2023 here. No problem!", "A white lie to avoid shame. The truth costs you just as little."]]],
    ["I have Tuesday at 8:15. Does that suit you?", [
      ["That's too early for me. Do you have something in the afternoon?", 2, "Thursday at 15:30?", "You're allowed to say what suits you. That's why she's asking."],
      ["Um, yes, fine.", 1, "I've put you down for Tuesday at 8:15.", "Great if it suits you. If it doesn't, you'll be cancelling next week."],
      ["I'll call back.", 0, "All right! Do remember we fill up quickly.", "Then you'll have to make this call twice."]]],
  ], own: "Think of a call you've been putting off. Write only your first sentence.", model: "Good afternoon, this is Sam. I'm calling to move my appointment on Friday.", checks: ["Who I am", "What I want", "No apology for calling"] },
  { id: "x8", k: "w", title: "A friend cancels again", who: "Nina", bg: "home", goal: "Third time in a row. Say that it bothers you, without a fight.", turns: [
    ["Hey, sorry, I can't make it tonight after all!", [
      ["Shame, I was looking forward to it. It's the third time now, and that does bother me.", 2, "Oh. Yeah, you're right, I hadn't noticed.", "What happened and how it makes you feel. No accusation."],
      ["No problem!!", 0, "You're the best! … You sure? Two exclamation marks.", "It is a problem. If you don't say so, Nina can't know."],
      ["Typical. You never make time for me.", 1, "Wow, okay. I'm just really busy.", "The feeling is fair, but \"never\" makes her defend herself."]]],
    ["Work has been completely mad lately.", [
      ["That sounds heavy. Are you okay?", 2, "Not really. I go to bed at nine and still feel tired.", "You can be disappointed and still care. That makes room."],
      ["I'm busy too, you know.", 0, "I know, I know …", "Now it's a contest over who has it worse."],
      ["You could have told me earlier.", 1, "True. I kept hoping I'd make it.", "A fair point. Ask how she is as well and it lands softer."]]],
    ["I really do want to see you, though.", [
      ["Me too. Shall we make it small? A walk on Sunday, an hour at most.", 2, "Yes! I can manage that. Sunday at 11.", "You make it easy for her and concrete for you both."],
      ["We'll see.", 0, "Okay … I'll message you.", "This keeps the hurt going. If you want to see her, say so."],
      ["Just tell me when you have time.", 1, "I will!", "Kind, but the plan is now back with the busiest person."]]],
  ], own: "Write one sentence about something that bothers you, without \"always\" or \"never\".", model: "When you're looking at your phone while I talk, I feel a bit unimportant.", checks: ["I name what happened", "I say what it does to me", "No always or never"] },
];

const SOURCES = [
  ["People notice you less than you think", "Gilovich, Medvec & Savitsky (2000), the spotlight effect", "https://pubmed.ncbi.nlm.nih.gov/10707330/"],
  ["People like you more than you think after a chat", "Boothby and colleagues (2018), the liking gap", "https://journals.sagepub.com/doi/abs/10.1177/0956797618783714"],
  ["Follow-up questions make people like you", "Huang and colleagues (2017)", "https://www.hks.harvard.edu/centers/cpl/publications/it-doesnt-hurt-ask-question-asking-increases-liking"],
  ["Talking to strangers is nicer than expected", "Epley & Schroeder (2014)", "https://faculty.haas.berkeley.edu/jschroeder/Publications/Epley%26Schroeder2014.pdf"],
  ["Watching yourself keeps anxiety going", "Spurr & Stopa (2002), review of self-focused attention", "https://pubmed.ncbi.nlm.nih.gov/12238248/"],
  ["Predict first, then compare", "Craske and colleagues (2014). Later studies are mixed on how much the size of the surprise matters.", "https://pmc.ncbi.nlm.nih.gov/articles/PMC4114726"],
];
