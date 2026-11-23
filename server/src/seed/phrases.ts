import type { Faker } from "@faker-js/faker";

/** Fill-in-the-blank sentences, so seeded Posts and Comments read like people wrote them rather than lorem ipsum. */
type Phrase = (faker: Faker) => string;

const POST_TEXTS: Phrase[] = [
  (f) => `Just finished "${f.book.title()}" by ${f.book.author()}. Still thinking about the ending.`,
  (f) => `Made ${f.food.dish()} for dinner tonight and it actually turned out great.`,
  (f) => `"${f.music.songName()}" has been on repeat all ${f.date.weekday()}.`,
  (f) => `Anyone else getting into ${f.music.genre()} lately? Send recommendations.`,
  (f) => `Weekend trip to ${f.location.city()} was exactly what I needed.`,
  (f) => `${f.animal.petName()} knocked my coffee off the desk again. Third time this week.`,
  (f) => `Hot take: ${f.food.fruit()} is the most underrated fruit.`,
  (f) => `Spent the whole afternoon debugging. Turns out the fix was one line. Of course it was.`,
  (f) => `Overheard at work: "${f.hacker.phrase()}" I have no idea what it means.`,
  (f) => `Finally tried the new ${f.food.ethnicCategory()} place downtown. Worth the wait.`,
  (f) => `Today's ${f.word.adjective()} moment: the bus actually arrived on time.`,
  (f) => `Reading list for next month: "${f.book.title()}", "${f.book.title()}", and whatever my friends recommend.`,
  (f) => `Learning to cook ${f.food.dish()} from scratch. Wish me luck.`,
  (f) => `Thinking about moving to ${f.location.city()}. Has anyone lived there?`,
  () => `The light this morning was something else.`,
  (f) => `Took ${f.animal.petName()} to the park and made three new dog friends. Zero human friends.`,
  (f) => `Rainy ${f.date.weekday()}, a good book, and a pot of tea. Perfect.`,
  (f) => `Ran my first 10k today. Legs are not speaking to me.`,
  (f) => `Signed up for a ${f.music.genre()} dance class. What have I done.`,
  (f) => `Small win: finally fixed the squeaky door. Feeling unstoppable.`,
  () => `What's a show you could rewatch forever? Asking for my weekend plans.`,
  () => `Coffee first, opinions later.`,
  () => `New week, new to-do list I will mostly ignore.`,
  () => `Trying to drink more water and fewer energy drinks. Day two.`,
];

const IMAGE_CAPTIONS: Phrase[] = [
  (f) => `View from ${f.location.city()} this morning.`,
  (f) => `${f.date.weekday()} walk.`,
  () => `Couldn't not take a picture of this.`,
  () => `Found this spot on a random detour.`,
  () => `No filter needed.`,
  () => `Out of office.`,
  (f) => `Somewhere near ${f.location.city()}.`,
  () => `Golden hour never misses.`,
];

const COMMENT_TEXTS: Phrase[] = [
  () => `This is great!`,
  () => `Love this.`,
  () => `Haha, same here.`,
  () => `Totally agree.`,
  () => `Wait, where is this?`,
  () => `Need the recipe please.`,
  () => `Adding it to my list.`,
  () => `This made my day.`,
  () => `Not sure I agree, but I respect it.`,
  () => `Congrats!`,
  () => `So jealous right now.`,
  () => `You have to tell me more about this.`,
  (f) => `Have you tried ${f.food.dish()}? Similar vibe.`,
  (f) => `Reminds me of my trip to ${f.location.city()}.`,
  (f) => `If you liked that, try "${f.book.title()}".`,
  (f) => `${f.animal.petName()} would approve.`,
];

export const postText = (faker: Faker) => faker.helpers.arrayElement(POST_TEXTS)(faker);
export const imageCaption = (faker: Faker) => faker.helpers.arrayElement(IMAGE_CAPTIONS)(faker);
export const commentText = (faker: Faker) => faker.helpers.arrayElement(COMMENT_TEXTS)(faker);
