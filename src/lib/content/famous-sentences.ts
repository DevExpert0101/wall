import type { WallSentence } from "@/lib/wall/engraved-layout";

/**
 * Words that lasted: famous sentences and the people who left them.
 *
 * Shown by default so the wall is never bare, and kept apart from paid
 * sentences: they have no number, no 🔥, no Wall and no prize, and every
 * surface labels them "From history". Attributions are the well-documented
 * ones; well-known misattributions were left out on purpose.
 * Every sentence fits the Wall's own limit (140 graphemes).
 */

export type FamousSentence = {
  id: string;
  text: string;
  author: string;
  /** Where it was said or written, when that helps. */
  source?: string;
};

export function famousStone(sentence: FamousSentence): WallSentence {
  return {
    id: `famous-${sentence.id}`,
    historicalId: sentence.id,
    text: sentence.text,
    publicNumber: 0,
    reactionCount: 0,
    author: sentence.author,
    meta: sentence.source ? `From history · ${sentence.source}` : "From history",
    acclaim: 0.5,
    style: famousStyle(sentence.id),
  };
}

export const FAMOUS_SENTENCES: readonly FamousSentence[] = [
  { id: "f01", text: "I think, therefore I am.", author: "René Descartes", source: "Discourse on the Method, 1637" },
  { id: "f02", text: "The only thing we have to fear is fear itself.", author: "Franklin D. Roosevelt", source: "Inaugural address, 1933" },
  { id: "f03", text: "That's one small step for man, one giant leap for mankind.", author: "Neil Armstrong", source: "The Moon, 1969" },
  { id: "f04", text: "I have a dream.", author: "Martin Luther King Jr.", source: "Washington, 1963" },
  { id: "f05", text: "Ask not what your country can do for you — ask what you can do for your country.", author: "John F. Kennedy", source: "Inaugural address, 1961" },
  { id: "f06", text: "The unexamined life is not worth living.", author: "Socrates", source: "Plato, Apology" },
  { id: "f07", text: "I came, I saw, I conquered.", author: "Julius Caesar", source: "47 BC" },
  { id: "f08", text: "To be, or not to be, that is the question.", author: "William Shakespeare", source: "Hamlet" },
  { id: "f09", text: "All the world's a stage, and all the men and women merely players.", author: "William Shakespeare", source: "As You Like It" },
  { id: "f10", text: "Give me liberty, or give me death!", author: "Patrick Henry", source: "Virginia, 1775" },
  { id: "f11", text: "We hold these truths to be self-evident, that all men are created equal.", author: "Thomas Jefferson", source: "Declaration of Independence, 1776" },
  { id: "f12", text: "Government of the people, by the people, for the people, shall not perish from the earth.", author: "Abraham Lincoln", source: "Gettysburg, 1863" },
  { id: "f13", text: "Injustice anywhere is a threat to justice everywhere.", author: "Martin Luther King Jr.", source: "Letter from Birmingham Jail, 1963" },
  { id: "f14", text: "The journey of a thousand miles begins with one step.", author: "Laozi", source: "Tao Te Ching" },
  { id: "f15", text: "Imagination is more important than knowledge.", author: "Albert Einstein", source: "1929" },
  { id: "f16", text: "We shall fight on the beaches.", author: "Winston Churchill", source: "House of Commons, 1940" },
  { id: "f17", text: "Never in the field of human conflict was so much owed by so many to so few.", author: "Winston Churchill", source: "1940" },
  { id: "f18", text: "Hope is the thing with feathers that perches in the soul.", author: "Emily Dickinson" },
  { id: "f19", text: "Two roads diverged in a wood, and I — I took the one less traveled by.", author: "Robert Frost", source: "The Road Not Taken" },
  { id: "f20", text: "Do not go gentle into that good night.", author: "Dylan Thomas" },
  { id: "f21", text: "No man is an island, entire of itself.", author: "John Donne", source: "Meditation XVII, 1624" },
  { id: "f22", text: "To err is human, to forgive divine.", author: "Alexander Pope", source: "An Essay on Criticism" },
  { id: "f23", text: "A thing of beauty is a joy for ever.", author: "John Keats", source: "Endymion" },
  { id: "f24", text: "It was the best of times, it was the worst of times.", author: "Charles Dickens", source: "A Tale of Two Cities" },
  { id: "f25", text: "Call me Ishmael.", author: "Herman Melville", source: "Moby-Dick" },
  { id: "f26", text: "All happy families are alike; each unhappy family is unhappy in its own way.", author: "Leo Tolstoy", source: "Anna Karenina" },
  { id: "f27", text: "So we beat on, boats against the current, borne back ceaselessly into the past.", author: "F. Scott Fitzgerald", source: "The Great Gatsby" },
  { id: "f28", text: "The mass of men lead lives of quiet desperation.", author: "Henry David Thoreau", source: "Walden" },
  { id: "f29", text: "Man is born free, and everywhere he is in chains.", author: "Jean-Jacques Rousseau", source: "The Social Contract" },
  { id: "f30", text: "The arc of the moral universe is long, but it bends toward justice.", author: "Martin Luther King Jr." },
  { id: "f31", text: "Nothing in life is to be feared, it is only to be understood.", author: "Marie Curie" },
  { id: "f32", text: "The only way to do great work is to love what you do.", author: "Steve Jobs", source: "Stanford, 2005" },
  { id: "f33", text: "Houston, we've had a problem.", author: "Jim Lovell", source: "Apollo 13, 1970" },
  { id: "f34", text: "Mr. Gorbachev, tear down this wall!", author: "Ronald Reagan", source: "Berlin, 1987" },
  { id: "f35", text: "Ich bin ein Berliner.", author: "John F. Kennedy", source: "Berlin, 1963" },
  { id: "f36", text: "Free at last, free at last, thank God Almighty we are free at last.", author: "Martin Luther King Jr.", source: "Washington, 1963" },
  { id: "f37", text: "Float like a butterfly, sting like a bee.", author: "Muhammad Ali" },
  { id: "f38", text: "If I have seen further, it is by standing on the shoulders of giants.", author: "Isaac Newton", source: "Letter to Robert Hooke, 1675" },
  { id: "f39", text: "Not all those who wander are lost.", author: "J. R. R. Tolkien", source: "The Fellowship of the Ring" },
  { id: "f40", text: "Whereof one cannot speak, thereof one must be silent.", author: "Ludwig Wittgenstein", source: "Tractatus, 1921" },
  { id: "f41", text: "Hell is other people.", author: "Jean-Paul Sartre", source: "No Exit, 1944" },
  { id: "f42", text: "One is not born, but rather becomes, a woman.", author: "Simone de Beauvoir", source: "The Second Sex, 1949" },
  { id: "f43", text: "Still I rise.", author: "Maya Angelou" },
  { id: "f44", text: "I am the master of my fate, I am the captain of my soul.", author: "William Ernest Henley", source: "Invictus" },
  { id: "f45", text: "The pen is mightier than the sword.", author: "Edward Bulwer-Lytton", source: "Richelieu, 1839" },
  { id: "f46", text: "Genius is one percent inspiration, ninety-nine percent perspiration.", author: "Thomas Edison" },
  { id: "f47", text: "Give me a place to stand, and I shall move the earth.", author: "Archimedes" },
  { id: "f48", text: "The die is cast.", author: "Julius Caesar", source: "The Rubicon, 49 BC" },
  { id: "f49", text: "Seize the day.", author: "Horace", source: "Odes" },
  { id: "f50", text: "That which we call a rose by any other name would smell as sweet.", author: "William Shakespeare", source: "Romeo and Juliet" },
  { id: "f51", text: "Tyger Tyger, burning bright, in the forests of the night.", author: "William Blake" },
  { id: "f52", text: "Because I could not stop for Death, he kindly stopped for me.", author: "Emily Dickinson" },
  { id: "f53", text: "We are such stuff as dreams are made on.", author: "William Shakespeare", source: "The Tempest" },
  { id: "f54", text: "I have nothing to offer but blood, toil, tears and sweat.", author: "Winston Churchill", source: "1940" },
  { id: "f55", text: "Knowledge is power.", author: "Francis Bacon" },
  { id: "f56", text: "The life of man, solitary, poor, nasty, brutish, and short.", author: "Thomas Hobbes", source: "Leviathan, 1651" },
  { id: "f57", text: "Et tu, Brute?", author: "William Shakespeare", source: "Julius Caesar" },
  { id: "f58", text: "Brevity is the soul of wit.", author: "William Shakespeare", source: "Hamlet" },
  { id: "f59", text: "To thine own self be true.", author: "William Shakespeare", source: "Hamlet" },
  { id: "f60", text: "The fault, dear Brutus, is not in our stars, but in ourselves.", author: "William Shakespeare", source: "Julius Caesar" },
  { id: "f61", text: "The course of true love never did run smooth.", author: "William Shakespeare", source: "A Midsummer Night's Dream" },
  { id: "f62", text: "Shall I compare thee to a summer's day?", author: "William Shakespeare", source: "Sonnet 18" },
  { id: "f63", text: "Now is the winter of our discontent.", author: "William Shakespeare", source: "Richard III" },
  { id: "f64", text: "Man is by nature a political animal.", author: "Aristotle", source: "Politics" },
  { id: "f65", text: "Abandon all hope, ye who enter here.", author: "Dante Alighieri", source: "Inferno" },
  { id: "f66", text: "It is a far, far better thing that I do, than I have ever done.", author: "Charles Dickens", source: "A Tale of Two Cities" },
  { id: "f67", text: "One must imagine Sisyphus happy.", author: "Albert Camus", source: "The Myth of Sisyphus, 1942" },
  { id: "f68", text: "April is the cruellest month.", author: "T. S. Eliot", source: "The Waste Land, 1922" },
  { id: "f69", text: "This is the way the world ends, not with a bang but a whimper.", author: "T. S. Eliot", source: "The Hollow Men, 1925" },
  { id: "f70", text: "I wandered lonely as a cloud.", author: "William Wordsworth" },
  { id: "f71", text: "The child is father of the man.", author: "William Wordsworth" },
  { id: "f72", text: "Water, water, every where, nor any drop to drink.", author: "Samuel Taylor Coleridge", source: "The Rime of the Ancient Mariner" },
  { id: "f73", text: "Season of mists and mellow fruitfulness.", author: "John Keats", source: "To Autumn" },
  { id: "f74", text: "I am large, I contain multitudes.", author: "Walt Whitman", source: "Song of Myself" },
  { id: "f75", text: "Quoth the Raven, “Nevermore.”", author: "Edgar Allan Poe", source: "The Raven, 1845" },
  { id: "f76", text: "It was a bright cold day in April, and the clocks were striking thirteen.", author: "George Orwell", source: "Nineteen Eighty-Four" },
  { id: "f77", text: "All animals are equal, but some animals are more equal than others.", author: "George Orwell", source: "Animal Farm" },
  { id: "f78", text: "Stay hungry. Stay foolish.", author: "Stewart Brand", source: "Whole Earth Catalog, 1974" },
  { id: "f79", text: "The medium is the message.", author: "Marshall McLuhan", source: "1964" },
  { id: "f80", text: "Speak softly and carry a big stick.", author: "Theodore Roosevelt" },
  { id: "f81", text: "A house divided against itself cannot stand.", author: "Abraham Lincoln", source: "1858" },
  { id: "f82", text: "With malice toward none, with charity for all.", author: "Abraham Lincoln", source: "1865" },
  { id: "f83", text: "I shall return.", author: "Douglas MacArthur", source: "1942" },
  { id: "f84", text: "Mr. Watson, come here, I want to see you.", author: "Alexander Graham Bell", source: "The first telephone call, 1876" },
  { id: "f85", text: "What hath God wrought.", author: "Samuel Morse", source: "The first long-distance telegraph, 1844" },
  { id: "f86", text: "We choose to go to the Moon.", author: "John F. Kennedy", source: "Rice University, 1962" },
  { id: "f87", text: "Darkness cannot drive out darkness; only light can do that.", author: "Martin Luther King Jr." },
  { id: "f88", text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela", source: "2003" },
  { id: "f89", text: "Well-behaved women seldom make history.", author: "Laurel Thatcher Ulrich", source: "1976" },
  { id: "f90", text: "He does not throw dice.", author: "Albert Einstein", source: "Letter to Max Born, 1926" },
  { id: "f91", text: "Know thyself.", author: "The Temple of Apollo at Delphi" },
  { id: "f92", text: "Nothing in excess.", author: "The Temple of Apollo at Delphi" },
  { id: "f93", text: "What does not kill me makes me stronger.", author: "Friedrich Nietzsche", source: "Twilight of the Idols" },
  { id: "f94", text: "God is dead.", author: "Friedrich Nietzsche", source: "The Gay Science" },
  { id: "f95", text: "Existence precedes essence.", author: "Jean-Paul Sartre", source: "1946" },
  { id: "f96", text: "The heart has its reasons which reason knows nothing of.", author: "Blaise Pascal", source: "Pensées" },
  { id: "f97", text: "Man is but a reed, the weakest in nature, but he is a thinking reed.", author: "Blaise Pascal", source: "Pensées" },
  { id: "f98", text: "Workers of the world, unite!", author: "Karl Marx and Friedrich Engels", source: "1848" },
  { id: "f99", text: "Time is money.", author: "Benjamin Franklin", source: "1748" },
  { id: "f100", text: "Well done is better than well said.", author: "Benjamin Franklin" },
  { id: "f101", text: "In this world nothing can be said to be certain, except death and taxes.", author: "Benjamin Franklin", source: "1789" },
  { id: "f102", text: "Art is long, life is short.", author: "Hippocrates" },
  { id: "f103", text: "Fortune favours the bold.", author: "Terence" },
  { id: "f104", text: "I am a citizen of the world.", author: "Diogenes" },
  { id: "f105", text: "Death, be not proud.", author: "John Donne" },
  { id: "f106", text: "Never send to know for whom the bell tolls; it tolls for thee.", author: "John Donne", source: "1624" },
  { id: "f107", text: "Hope springs eternal in the human breast.", author: "Alexander Pope", source: "An Essay on Man" },
  { id: "f108", text: "A little learning is a dangerous thing.", author: "Alexander Pope" },
  { id: "f109", text: "Fools rush in where angels fear to tread.", author: "Alexander Pope" },
  { id: "f110", text: "Laugh, and the world laughs with you; weep, and you weep alone.", author: "Ella Wheeler Wilcox", source: "1883" },
  { id: "f111", text: "I am the greatest.", author: "Muhammad Ali" },
  { id: "f112", text: "Something there is that doesn't love a wall.", author: "Robert Frost" },
  { id: "f113", text: "Good fences make good neighbors.", author: "Robert Frost" },
  { id: "f114", text: "The woods are lovely, dark and deep, but I have promises to keep.", author: "Robert Frost" },
  { id: "f115", text: "Rage, rage against the dying of the light.", author: "Dylan Thomas" },
  { id: "f116", text: "Beauty is truth, truth beauty.", author: "John Keats" },
  { id: "f117", text: "Look on my works, ye Mighty, and despair!", author: "Percy Bysshe Shelley" },
  { id: "f118", text: "We are all in the gutter, but some of us are looking at the stars.", author: "Oscar Wilde" },
  { id: "f119", text: "I can resist everything except temptation.", author: "Oscar Wilde" },
  { id: "f120", text: "East is East, and West is West, and never the twain shall meet.", author: "Rudyard Kipling" },
  { id: "f121", text: "Do I dare disturb the universe?", author: "T. S. Eliot" },
  { id: "f122", text: "In my end is my beginning.", author: "T. S. Eliot" },
  { id: "f123", text: "The love that moves the sun and the other stars.", author: "Dante Alighieri" },
  { id: "f124", text: "Midway upon the journey of our life I found myself within a forest dark.", author: "Dante Alighieri" },
  { id: "f125", text: "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.", author: "Jane Austen" },
  { id: "f126", text: "Reader, I married him.", author: "Charlotte Brontë" },
  { id: "f127", text: "Whatever our souls are made of, his and mine are the same.", author: "Emily Brontë" },
  { id: "f128", text: "There is no greater agony than bearing an untold story inside you.", author: "Maya Angelou" },
  { id: "f129", text: "Those who cannot remember the past are condemned to repeat it.", author: "George Santayana" },
  { id: "f130", text: "Liberty, equality, fraternity.", author: "Motto of the French Republic" },
  { id: "f131", text: "Man is the measure of all things.", author: "Protagoras" },
  { id: "f132", text: "No man ever steps in the same river twice.", author: "Heraclitus" },
  { id: "f133", text: "Blessed are the meek: for they shall inherit the earth.", author: "Gospel of Matthew" },
  { id: "f134", text: "Ask, and it shall be given you; seek, and ye shall find.", author: "Gospel of Matthew" },
  { id: "f135", text: "To every thing there is a season, and a time to every purpose under the heaven.", author: "Ecclesiastes" },
  { id: "f136", text: "Vanity of vanities; all is vanity.", author: "Ecclesiastes" },
  { id: "f137", text: "In the beginning was the Word.", author: "Gospel of John" },
  { id: "f138", text: "The Way that can be told is not the eternal Way.", author: "Laozi" },
  { id: "f139", text: "What you do not want done to yourself, do not do to others.", author: "Confucius" },
  { id: "f140", text: "To know what you know and to know what you do not know, that is true knowledge.", author: "Confucius" },
  { id: "f141", text: "Peace cannot be kept by force; it can only be achieved by understanding.", author: "Albert Einstein" },
  { id: "f142", text: "The important thing is not to stop questioning.", author: "Albert Einstein" },
  { id: "f143", text: "Truth is stranger than fiction.", author: "Mark Twain" },
  { id: "f144", text: "The report of my death was an exaggeration.", author: "Mark Twain" },
  { id: "f145", text: "The lady doth protest too much, methinks.", author: "William Shakespeare" },
  { id: "f146", text: "Out, out, brief candle!", author: "William Shakespeare" },
  { id: "f147", text: "We few, we happy few, we band of brothers.", author: "William Shakespeare" },
  { id: "f148", text: "Friends, Romans, countrymen, lend me your ears.", author: "William Shakespeare" },
  { id: "f149", text: "The quality of mercy is not strained.", author: "William Shakespeare" },
  { id: "f150", text: "Four score and seven years ago our fathers brought forth on this continent a new nation.", author: "Abraham Lincoln" },
  { id: "f151", text: "These are the times that try men's souls.", author: "Thomas Paine" },
  { id: "f152", text: "The world is my country, and to do good is my religion.", author: "Thomas Paine" },
  { id: "f153", text: "Nature does nothing in vain.", author: "Aristotle" },
  { id: "f154", text: "Life can only be understood backwards; but it must be lived forwards.", author: "Søren Kierkegaard" },
  { id: "f155", text: "He who has a why to live can bear almost any how.", author: "Friedrich Nietzsche" },
  { id: "f156", text: "Man is condemned to be free.", author: "Jean-Paul Sartre" },
  { id: "f157", text: "The limits of my language mean the limits of my world.", author: "Ludwig Wittgenstein" },
  { id: "f158", text: "I'm nobody! Who are you?", author: "Emily Dickinson" },
  { id: "f159", text: "Tell all the truth but tell it slant.", author: "Emily Dickinson" },
  { id: "f160", text: "All we have to decide is what to do with the time that is given us.", author: "J. R. R. Tolkien" },
  { id: "f161", text: "So it goes.", author: "Kurt Vonnegut" },
  { id: "f162", text: "The sky above the port was the color of television, tuned to a dead channel.", author: "William Gibson" },
  { id: "f163", text: "We must cultivate our garden.", author: "Voltaire" },
  { id: "f164", text: "If God did not exist, it would be necessary to invent him.", author: "Voltaire" },
  { id: "f165", text: "I am not afraid of storms, for I am learning how to sail my ship.", author: "Louisa May Alcott" },
  { id: "f166", text: "The personal is political.", author: "Carol Hanisch" },
  { id: "f167", text: "Carthage must be destroyed.", author: "Cato the Elder" },
];

/** A day's selection, the same for everyone on that UTC day, different the next. */
export function famousForDay(count: number, at: Date = new Date()): FamousSentence[] {
  const day = Math.floor(at.getTime() / 86_400_000);
  const n = FAMOUS_SENTENCES.length;
  const step = 23; // coprime with the list length, so a day's picks are spread out
  const picked: FamousSentence[] = [];
  for (let i = 0; i < Math.min(count, n); i += 1) {
    picked.push(FAMOUS_SENTENCES[(day * 7 + i * step) % n]!);
  }
  return picked;
}

/**
 * Each famous sentence is cut in a lettering style of its own, fixed by its
 * id: about two in five classic, the rest italic, handwritten, carved
 * capitals or modern.
 */
export function famousStyle(id: string): "classic" | "italic" | "script" | "carved" | "modern" {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const r = (h >>> 0) % 100;
  if (r < 40) return "classic";
  if (r < 55) return "italic";
  if (r < 70) return "script";
  if (r < 85) return "carved";
  return "modern";
}
