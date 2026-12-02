/*
  All site copy lives here, so content can change without touching layout.
  `href: null` marks a reserved slot that is shown as "soon" until filled in.
*/

export type Accent = "sky" | "grass" | "soil" | "berry" | "lilac" | "sun";

export interface LinkSlot {
  label: string;
  href: string | null;
}

export const profile = {
  name: "Guilherme Alves Nunes",
  firstName: "Guilherme",
  role: "Machine Learning & AI Engineer",
  promise: "turning data into things that work for you.",
  status: "Computer Science student",
};

export const site = {
  title: `${profile.name} — ${profile.role}`,
  description:
    "Guilherme Alves Nunes is a Machine Learning & AI Engineer building models, AI agents and automations that turn data into things that work for you.",
  lang: "en",
};

// Reserved: add the URLs when ready.
export const socials: LinkSlot[] = [
  { label: "GitHub", href: null },
  { label: "LinkedIn", href: null },
];

export const nav = [
  { label: "About", href: "#about" },
  { label: "Skills", href: "#ml-ai" },
  { label: "Projects", href: "#harvest" },
  { label: "Contact", href: "#contact" },
];

export const about = {
  id: "about",
  place: "The Farmhouse",
  accent: "sky" as Accent,
  title: `Hi, I'm ${profile.firstName}`,
  paragraphs: [
    "I study Computer Science and spend most of my time building machine learning models, AI tools and automations.",
    "I like the whole path: cleaning the data, training and testing the model, and wiring it into something people actually use.",
    "I also edit video and design, so I care about how a project is presented, not only how it runs.",
  ],
};

export interface SkillArea {
  id: string;
  place: string;
  accent: Accent;
  title: string;
  intro: string;
  groups: { name: string; items: string[] }[];
}

export const skillAreas: SkillArea[] = [
  {
    id: "ml-ai",
    place: "The Fields",
    accent: "grass",
    title: "Machine Learning & AI",
    intro:
      "Models, AI tools and automations. Most of my work happens here.",
    groups: [
      {
        name: "Machine Learning",
        items: [
          "Deep Neural Networks",
          "Supervised Learning",
          "Unsupervised Learning",
          "scikit-learn",
          "pandas",
          "NumPy",
          "Matplotlib",
          "Seaborn",
          "Python",
        ],
      },
      {
        name: "AI Engineering",
        items: ["OpenAI", "Claude", "Gemini", "Grok", "LangChain", "RAG", "Agent SDKs"],
      },
      {
        name: "Automation",
        items: ["n8n", "APIs & integrations", "Workflow automation"],
      },
    ],
  },
  {
    id: "engineering",
    place: "The Barn",
    accent: "soil",
    title: "Software Engineering",
    intro: "The languages and habits behind everything else.",
    groups: [
      {
        name: "Languages & practices",
        items: ["Python", "SQL", "Object-Oriented Programming", "HTML", "CSS", "JavaScript"],
      },
    ],
  },
  {
    id: "studio",
    place: "The Drive-in",
    accent: "berry",
    title: "Creative Studio",
    intro: "Video, motion and design, for when an idea needs to be seen and not just explained.",
    groups: [
      {
        name: "Craft",
        items: ["Presentations", "High-quality video", "Motion design", "Animation", "Web design", "Art"],
      },
    ],
  },
  {
    id: "leadership",
    place: "The Bandstand",
    accent: "lilac",
    title: "Leadership & Communication",
    intro: "Leading people, and explaining technical work to people who don't write code.",
    groups: [
      {
        name: "People skills",
        items: ["Leadership", "Communication", "Storytelling", "English"],
      },
    ],
  },
];

export const harvest = {
  id: "harvest",
  place: "The Market",
  accent: "sun" as Accent,
  title: "Projects",
  intro: "Projects are on their way. This stall will show them soon.",
  // Reserved: replace with real projects later.
  projects: [] as { title: string; summary: string; tags: string[]; href?: string }[],
  placeholderCount: 3,
};

export const contact = {
  id: "contact",
  place: "The Mailbox",
  accent: "berry" as Accent,
  title: "Get in touch",
  intro:
    "Have a project, a question or an idea? Send me a message.",
  // Reserved: add the channels when ready.
  channels: [
    { label: "Email", href: null },
    { label: "LinkedIn", href: null },
    { label: "GitHub", href: null },
  ] as LinkSlot[],
};
