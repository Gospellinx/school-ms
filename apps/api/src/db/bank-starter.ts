/**
 * Starter questions for LearnPeak's shared bank, written by the LearnPeak team in the style of
 * WAEC, NECO, JAMB and BECE papers. They are original practice questions, not copies of past papers.
 */
type Q = {
  subject: string;
  exam: 'bece' | 'waec' | 'neco' | 'jamb';
  sectionKind: 'junior_secondary' | 'senior_secondary';
  topic: string;
  body: string;
  options: [string, string, string, string];
  answer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
};

const SS = 'senior_secondary' as const;
const JS = 'junior_secondary' as const;

const RAW: Q[] = [
  // ---------------------------------------------------------------- Mathematics
  { subject: 'Mathematics', exam: 'waec', sectionKind: SS, topic: 'Indices', body: 'Simplify 2⁵ × 2³ ÷ 2⁴.', options: ['2²', '2⁴', '2⁶', '2¹²'], answer: 'B', explanation: 'Add powers when multiplying and subtract when dividing: 5 + 3 − 4 = 4.' },
  { subject: 'Mathematics', exam: 'waec', sectionKind: SS, topic: 'Logarithms', body: 'Evaluate log₁₀ 1000 − log₁₀ 10.', options: ['1', '2', '3', '100'], answer: 'B', explanation: 'log₁₀ 1000 = 3 and log₁₀ 10 = 1, so the difference is 2.' },
  { subject: 'Mathematics', exam: 'waec', sectionKind: SS, topic: 'Quadratic equations', body: 'Find the roots of x² − 5x + 6 = 0.', options: ['x = 1 or 6', 'x = −2 or −3', 'x = 2 or 3', 'x = −1 or 6'], answer: 'C', explanation: 'x² − 5x + 6 = (x − 2)(x − 3), so x = 2 or x = 3.' },
  { subject: 'Mathematics', exam: 'jamb', sectionKind: SS, topic: 'Percentages', body: 'A trader buys a radio for ₦8,000 and sells it for ₦10,000. Find the percentage profit.', options: ['20%', '25%', '30%', '40%'], answer: 'B', explanation: 'Profit is ₦2,000. As a percentage of cost: 2,000 ÷ 8,000 × 100 = 25%.' },
  { subject: 'Mathematics', exam: 'jamb', sectionKind: SS, topic: 'Probability', body: 'A fair die is thrown once. What is the probability of getting a number greater than 4?', options: ['1/6', '1/3', '1/2', '2/3'], answer: 'B', explanation: 'Only 5 and 6 are greater than 4: 2 out of 6 outcomes, which is 1/3.' },
  { subject: 'Mathematics', exam: 'neco', sectionKind: SS, topic: 'Mensuration', body: 'Find the area of a circle of radius 7 cm. (Take π = 22/7)', options: ['44 cm²', '88 cm²', '154 cm²', '308 cm²'], answer: 'C', explanation: 'Area = πr² = 22/7 × 7 × 7 = 154 cm².' },
  { subject: 'Mathematics', exam: 'neco', sectionKind: SS, topic: 'Statistics', body: 'Find the mean of 4, 7, 9, 10 and 15.', options: ['7', '9', '10', '45'], answer: 'B', explanation: 'The sum is 45 and there are 5 numbers, so the mean is 45 ÷ 5 = 9.' },
  { subject: 'Mathematics', exam: 'waec', sectionKind: SS, topic: 'Simultaneous equations', body: 'Solve: x + y = 7 and x − y = 1.', options: ['x = 3, y = 4', 'x = 4, y = 3', 'x = 5, y = 2', 'x = 6, y = 1'], answer: 'B', explanation: 'Adding the equations gives 2x = 8, so x = 4 and y = 3.' },
  { subject: 'Mathematics', exam: 'bece', sectionKind: JS, topic: 'Fractions', body: 'Simplify 3/4 + 1/6.', options: ['4/10', '11/12', '5/6', '1'], answer: 'B', explanation: 'With a common denominator of 12: 9/12 + 2/12 = 11/12.' },
  { subject: 'Mathematics', exam: 'bece', sectionKind: JS, topic: 'Number bases', body: 'Convert 1011 in base two to base ten.', options: ['9', '10', '11', '13'], answer: 'C', explanation: '1×8 + 0×4 + 1×2 + 1×1 = 11.' },
  { subject: 'Mathematics', exam: 'bece', sectionKind: JS, topic: 'Angles', body: 'Two angles of a triangle are 50° and 70°. Find the third angle.', options: ['50°', '60°', '70°', '120°'], answer: 'B', explanation: 'Angles in a triangle add up to 180°: 180 − 50 − 70 = 60°.' },
  { subject: 'Mathematics', exam: 'bece', sectionKind: JS, topic: 'Ratio', body: 'Share ₦600 between Ada and Bayo in the ratio 2 : 3. How much does Bayo get?', options: ['₦200', '₦240', '₦300', '₦360'], answer: 'D', explanation: 'There are 5 parts of ₦120 each. Bayo gets 3 parts: ₦360.' },

  // ---------------------------------------------------------------- English
  { subject: 'English Language', exam: 'waec', sectionKind: SS, topic: 'Concord', body: 'Choose the option that best completes the sentence: Neither the teacher nor the students ___ in the hall.', options: ['was', 'were', 'is', 'has been'], answer: 'B', explanation: 'With neither…nor, the verb agrees with the nearer subject, “students”, which is plural.' },
  { subject: 'English Language', exam: 'waec', sectionKind: SS, topic: 'Antonyms', body: 'Choose the word opposite in meaning to the underlined word: The manager was very GENEROUS with his time.', options: ['kind', 'stingy', 'lavish', 'patient'], answer: 'B', explanation: 'Generous means giving freely; stingy means unwilling to give.' },
  { subject: 'English Language', exam: 'jamb', sectionKind: SS, topic: 'Synonyms', body: 'Choose the word nearest in meaning to the underlined word: Her explanation was LUCID.', options: ['clear', 'long', 'confusing', 'loud'], answer: 'A', explanation: 'Lucid means easy to understand, that is, clear.' },
  { subject: 'English Language', exam: 'jamb', sectionKind: SS, topic: 'Idioms', body: 'What does “to bury the hatchet” mean?', options: ['to hide a weapon', 'to make peace', 'to start a fight', 'to dig a farm'], answer: 'B', explanation: 'To bury the hatchet is to end a quarrel and make peace.' },
  { subject: 'English Language', exam: 'neco', sectionKind: SS, topic: 'Prepositions', body: 'Choose the correct option: The principal congratulated her ___ her success.', options: ['for', 'on', 'at', 'with'], answer: 'B', explanation: 'We congratulate someone on something.' },
  { subject: 'English Language', exam: 'neco', sectionKind: SS, topic: 'Tenses', body: 'Choose the correct option: By the time we arrived, the film ___.', options: ['has started', 'had started', 'starts', 'was start'], answer: 'B', explanation: 'An action completed before another past action takes the past perfect: had started.' },
  { subject: 'English Language', exam: 'waec', sectionKind: SS, topic: 'Oral English', body: 'Which word has the same vowel sound as “seat”?', options: ['sit', 'set', 'key', 'sat'], answer: 'C', explanation: '“Seat” and “key” both have the long /iː/ sound.' },
  { subject: 'English Language', exam: 'bece', sectionKind: JS, topic: 'Parts of speech', body: 'In the sentence “She sang beautifully”, the word “beautifully” is ___.', options: ['a noun', 'an adjective', 'an adverb', 'a verb'], answer: 'C', explanation: 'It tells us how she sang, so it is an adverb.' },
  { subject: 'English Language', exam: 'bece', sectionKind: JS, topic: 'Plurals', body: 'What is the plural of “child”?', options: ['childs', 'childes', 'children', 'childrens'], answer: 'C', explanation: '“Child” has an irregular plural: children.' },
  { subject: 'English Language', exam: 'bece', sectionKind: JS, topic: 'Punctuation', body: 'Which sentence is punctuated correctly?', options: ['Where are you going.', 'Where are you going?', 'where are you going?', 'Where, are you going?'], answer: 'B', explanation: 'A question starts with a capital letter and ends with a question mark.' },

  // ---------------------------------------------------------------- Physics
  { subject: 'Physics', exam: 'waec', sectionKind: SS, topic: 'Motion', body: 'A car moves from rest and reaches 20 m/s in 5 s. Find its acceleration.', options: ['2 m/s²', '4 m/s²', '25 m/s²', '100 m/s²'], answer: 'B', explanation: 'a = (v − u) ÷ t = (20 − 0) ÷ 5 = 4 m/s².' },
  { subject: 'Physics', exam: 'waec', sectionKind: SS, topic: 'Work and energy', body: 'A force of 10 N moves a box 3 m in the direction of the force. Find the work done.', options: ['3.3 J', '13 J', '30 J', '300 J'], answer: 'C', explanation: 'Work = force × distance = 10 × 3 = 30 J.' },
  { subject: 'Physics', exam: 'jamb', sectionKind: SS, topic: 'Current electricity', body: 'A 12 V battery drives a current of 3 A through a resistor. Find the resistance.', options: ['0.25 Ω', '4 Ω', '15 Ω', '36 Ω'], answer: 'B', explanation: 'By Ohm’s law, R = V ÷ I = 12 ÷ 3 = 4 Ω.' },
  { subject: 'Physics', exam: 'jamb', sectionKind: SS, topic: 'Waves', body: 'A wave has a frequency of 50 Hz and a wavelength of 2 m. Find its speed.', options: ['25 m/s', '52 m/s', '100 m/s', '200 m/s'], answer: 'C', explanation: 'v = fλ = 50 × 2 = 100 m/s.' },
  { subject: 'Physics', exam: 'neco', sectionKind: SS, topic: 'Heat', body: 'Which of these is the best conductor of heat?', options: ['Wood', 'Copper', 'Plastic', 'Air'], answer: 'B', explanation: 'Metals such as copper conduct heat well; wood, plastic and air are insulators.' },
  { subject: 'Physics', exam: 'neco', sectionKind: SS, topic: 'Pressure', body: 'A force of 200 N acts on an area of 4 m². Find the pressure.', options: ['50 Pa', '196 Pa', '204 Pa', '800 Pa'], answer: 'A', explanation: 'Pressure = force ÷ area = 200 ÷ 4 = 50 Pa.' },
  { subject: 'Physics', exam: 'waec', sectionKind: SS, topic: 'Light', body: 'The image formed by a plane mirror is ___.', options: ['real and inverted', 'virtual and upright', 'real and magnified', 'virtual and diminished'], answer: 'B', explanation: 'A plane mirror gives a virtual, upright image the same size as the object.' },
  { subject: 'Physics', exam: 'jamb', sectionKind: SS, topic: 'Measurement', body: 'Which of these is a derived quantity?', options: ['Mass', 'Length', 'Time', 'Velocity'], answer: 'D', explanation: 'Velocity is derived from length and time; the others are fundamental.' },

  // ---------------------------------------------------------------- Chemistry
  { subject: 'Chemistry', exam: 'waec', sectionKind: SS, topic: 'Atomic structure', body: 'An atom has 11 protons and 12 neutrons. What is its mass number?', options: ['1', '11', '12', '23'], answer: 'D', explanation: 'Mass number = protons + neutrons = 11 + 12 = 23.' },
  { subject: 'Chemistry', exam: 'waec', sectionKind: SS, topic: 'Acids and bases', body: 'A solution with a pH of 2 is ___.', options: ['strongly acidic', 'weakly acidic', 'neutral', 'strongly alkaline'], answer: 'A', explanation: 'pH values well below 7 are strongly acidic.' },
  { subject: 'Chemistry', exam: 'jamb', sectionKind: SS, topic: 'Mole concept', body: 'How many moles are in 36 g of water? (H = 1, O = 16)', options: ['0.5', '1', '2', '18'], answer: 'C', explanation: 'Water has a molar mass of 18 g/mol, so 36 ÷ 18 = 2 moles.' },
  { subject: 'Chemistry', exam: 'jamb', sectionKind: SS, topic: 'Periodic table', body: 'Elements in the same group of the periodic table have the same ___.', options: ['mass number', 'number of valence electrons', 'number of neutrons', 'atomic radius'], answer: 'B', explanation: 'A group shares the same number of outer (valence) electrons, so the elements react alike.' },
  { subject: 'Chemistry', exam: 'neco', sectionKind: SS, topic: 'Separation techniques', body: 'Which method best separates salt from salt water?', options: ['Filtration', 'Evaporation', 'Decantation', 'Sieving'], answer: 'B', explanation: 'Evaporating the water leaves the dissolved salt behind.' },
  { subject: 'Chemistry', exam: 'neco', sectionKind: SS, topic: 'Chemical bonding', body: 'The bond in sodium chloride is ___.', options: ['covalent', 'ionic', 'metallic', 'hydrogen'], answer: 'B', explanation: 'Sodium gives an electron to chlorine, forming ions held by an ionic bond.' },
  { subject: 'Chemistry', exam: 'waec', sectionKind: SS, topic: 'Organic chemistry', body: 'What is the general formula of the alkanes?', options: ['CₙH₂ₙ', 'CₙH₂ₙ₊₂', 'CₙH₂ₙ₋₂', 'CₙH₂ₙ₊₁OH'], answer: 'B', explanation: 'Alkanes are saturated hydrocarbons with the formula CₙH₂ₙ₊₂, such as methane, CH₄.' },
  { subject: 'Chemistry', exam: 'jamb', sectionKind: SS, topic: 'Gas laws', body: 'At constant temperature, the volume of a fixed mass of gas is inversely proportional to its pressure. This is ___.', options: ['Charles’s law', 'Boyle’s law', 'Avogadro’s law', 'Graham’s law'], answer: 'B', explanation: 'Boyle’s law: PV is constant at a fixed temperature.' },

  // ---------------------------------------------------------------- Biology
  { subject: 'Biology', exam: 'waec', sectionKind: SS, topic: 'Cell biology', body: 'Which organelle is the site of aerobic respiration?', options: ['Nucleus', 'Ribosome', 'Mitochondrion', 'Chloroplast'], answer: 'C', explanation: 'The mitochondrion releases energy from food by aerobic respiration.' },
  { subject: 'Biology', exam: 'waec', sectionKind: SS, topic: 'Photosynthesis', body: 'Which gas do green plants take in for photosynthesis?', options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'], answer: 'B', explanation: 'Plants use carbon dioxide and water, with light, to make glucose and release oxygen.' },
  { subject: 'Biology', exam: 'jamb', sectionKind: SS, topic: 'Genetics', body: 'Two parents with genotype Aa are crossed. What fraction of the offspring is expected to be aa?', options: ['0', '1/4', '1/2', '3/4'], answer: 'B', explanation: 'Aa × Aa gives AA, Aa, Aa and aa: one in four is aa.' },
  { subject: 'Biology', exam: 'jamb', sectionKind: SS, topic: 'Ecology', body: 'In a food chain, green plants are ___.', options: ['producers', 'primary consumers', 'decomposers', 'secondary consumers'], answer: 'A', explanation: 'Green plants make their own food, so they are producers.' },
  { subject: 'Biology', exam: 'neco', sectionKind: SS, topic: 'Nutrition', body: 'Deficiency of vitamin C causes ___.', options: ['rickets', 'scurvy', 'beriberi', 'night blindness'], answer: 'B', explanation: 'Scurvy (bleeding gums, slow healing) comes from too little vitamin C.' },
  { subject: 'Biology', exam: 'neco', sectionKind: SS, topic: 'Transport', body: 'Which blood vessels carry blood away from the heart?', options: ['Veins', 'Arteries', 'Capillaries', 'Lymph vessels'], answer: 'B', explanation: 'Arteries carry blood away from the heart; veins bring it back.' },
  { subject: 'Biology', exam: 'waec', sectionKind: SS, topic: 'Reproduction', body: 'Fertilisation in humans normally takes place in the ___.', options: ['uterus', 'ovary', 'oviduct (fallopian tube)', 'vagina'], answer: 'C', explanation: 'The sperm meets the egg in the oviduct.' },
  { subject: 'Biology', exam: 'jamb', sectionKind: SS, topic: 'Classification', body: 'Which of these is a mammal?', options: ['Shark', 'Bat', 'Frog', 'Lizard'], answer: 'B', explanation: 'Bats have fur and feed their young on milk, so they are mammals.' },

  // ---------------------------------------------------------------- Basic Science and Social Studies (BECE)
  { subject: 'Basic Science', exam: 'bece', sectionKind: JS, topic: 'Living things', body: 'Which of these is NOT a characteristic of living things?', options: ['Growth', 'Reproduction', 'Rusting', 'Respiration'], answer: 'C', explanation: 'Rusting happens to iron, which is not alive.' },
  { subject: 'Basic Science', exam: 'bece', sectionKind: JS, topic: 'Matter', body: 'Water changing from liquid to gas is called ___.', options: ['condensation', 'evaporation', 'melting', 'freezing'], answer: 'B', explanation: 'Evaporation turns liquid water into water vapour.' },
  { subject: 'Basic Science', exam: 'bece', sectionKind: JS, topic: 'Energy', body: 'A torch battery changes chemical energy to ___ energy.', options: ['sound', 'electrical', 'nuclear', 'wind'], answer: 'B', explanation: 'A battery stores chemical energy and releases it as electrical energy.' },
  { subject: 'Basic Science', exam: 'bece', sectionKind: JS, topic: 'Human body', body: 'Which organ pumps blood round the body?', options: ['Lungs', 'Liver', 'Heart', 'Kidney'], answer: 'C', explanation: 'The heart is the pump of the circulatory system.' },
  { subject: 'Social Studies', exam: 'bece', sectionKind: JS, topic: 'Nigeria', body: 'Nigeria became independent in ___.', options: ['1914', '1960', '1963', '1999'], answer: 'B', explanation: 'Nigeria gained independence on 1 October 1960.' },
  { subject: 'Social Studies', exam: 'bece', sectionKind: JS, topic: 'Government', body: 'The arm of government that makes laws is the ___.', options: ['executive', 'judiciary', 'legislature', 'police'], answer: 'C', explanation: 'The legislature (National Assembly) makes laws.' },
  { subject: 'Social Studies', exam: 'bece', sectionKind: JS, topic: 'Culture', body: 'The way of life of a people is called their ___.', options: ['religion', 'culture', 'tribe', 'language'], answer: 'B', explanation: 'Culture covers a people’s customs, beliefs, food, dress and language.' },

  // ---------------------------------------------------------------- Economics
  { subject: 'Economics', exam: 'waec', sectionKind: SS, topic: 'Demand and supply', body: 'When the price of a normal good rises, other things being equal, the quantity demanded ___.', options: ['rises', 'falls', 'stays the same', 'doubles'], answer: 'B', explanation: 'The law of demand: higher price, lower quantity demanded.' },
  { subject: 'Economics', exam: 'jamb', sectionKind: SS, topic: 'Basic concepts', body: 'The alternative given up when a choice is made is the ___.', options: ['scale of preference', 'opportunity cost', 'money cost', 'marginal cost'], answer: 'B', explanation: 'Opportunity cost is the next best alternative forgone.' },
  { subject: 'Economics', exam: 'neco', sectionKind: SS, topic: 'Money', body: 'Which of these is a function of money?', options: ['Medium of exchange', 'Source of rainfall', 'Means of transport', 'Factor of production'], answer: 'A', explanation: 'Money serves as a medium of exchange, a store of value, a unit of account and a standard of deferred payment.' },
];

export const BANK_STARTER = RAW.map((q) => ({
  subject: q.subject,
  exam: q.exam,
  sectionKind: q.sectionKind,
  topic: q.topic,
  body: q.body,
  options: q.options.map((text, i) => ({ key: 'ABCD'[i], text })),
  answer: q.answer,
  explanation: q.explanation,
  year: null,
}));
