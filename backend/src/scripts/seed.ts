import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';

async function main() {
  const passwordHash = await bcrypt.hash('Demo@1234', 10);

  // Clean existing data (child records first)
  await prisma.notification.deleteMany();
  await prisma.mentorQuestion.deleteMany();
  await prisma.message.deleteMany();
  await prisma.roomMember.deleteMany();
  await prisma.room.deleteMany();
  await prisma.quizAttempt.deleteMany();
  await prisma.question.deleteMany();
  await prisma.quiz.deleteMany();
  await prisma.bookmark.deleteMany();
  await prisma.note.deleteMany();
  await prisma.goal.deleteMany();
  await prisma.lessonProgress.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.dailyActivity.deleteMany();
  await prisma.lesson.deleteMany();
  await prisma.course.deleteMany();
  await prisma.user.deleteMany();

  const [admin, mentor, learner, sarah] = await Promise.all([
    prisma.user.create({
      data: {
        name: 'Platform Admin',
        email: 'admin@test.com',
        passwordHash,
        role: 'ADMIN',
        bio: 'Administrator of the learning platform.',
        timezone: 'UTC',
        weeklyGoalMinutes: 120,
      },
    }),
    prisma.user.create({
      data: {
        name: 'Dr. Amina Benali',
        email: 'mentor@test.com',
        passwordHash,
        role: 'MENTOR',
        bio: 'Full-stack engineer and educator passionate about helping learners build real projects.',
        timezone: 'Europe/Paris',
        weeklyGoalMinutes: 180,
      },
    }),
    prisma.user.create({
      data: {
        name: 'Youssef Karim',
        email: 'learner@test.com',
        passwordHash,
        role: 'LEARNER',
        bio: 'Aspiring web developer learning step by step.',
        timezone: 'UTC',
        weeklyGoalMinutes: 300,
      },
    }),
    prisma.user.create({
      data: {
        name: 'Sarah Mansouri',
        email: 'sarah@test.com',
        passwordHash,
        role: 'LEARNER',
        bio: 'Data enthusiast exploring Python and analytics.',
        timezone: 'UTC',
        weeklyGoalMinutes: 240,
      },
    }),
  ]);

  const webCourse = await prisma.course.create({
    data: {
      title: 'Modern Web Development Foundations',
      description:
        'Build a solid foundation in modern web development. Learn how the web works, write semantic HTML, style responsive interfaces with CSS, and add interactivity with JavaScript.',
      category: 'Web Development',
      level: 'Beginner',
      published: true,
      authorId: mentor.id,
      lessons: {
        create: [
          {
            title: 'How the Web Works',
            position: 1,
            kind: 'TEXT',
            estMinutes: 12,
            contentMd: `# How the Web Works

Every time you open a website, a conversation happens between your browser and a web server.

## The request-response cycle

1. You type a URL such as \`https://example.com\`.
2. The browser resolves the domain name to an IP address using **DNS**.
3. The browser sends an **HTTP request** to the server.
4. The server responds with status code, headers, and a body (usually HTML).
5. The browser parses the HTML and requests CSS, JavaScript, and images.

## Key terms

- **Client**: the browser running on your device.
- **Server**: a computer that listens for requests and sends responses.
- **HTTP**: the protocol that defines how requests and responses are formatted.

> Understanding this cycle makes debugging much easier: every network problem can be traced to a missing request, a slow response, or a bad response.`,
          },
          {
            title: 'Semantic HTML & Accessibility',
            position: 2,
            kind: 'VIDEO',
            estMinutes: 15,
            videoUrl:
              'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
            contentMd: `# Semantic HTML & Accessibility

Semantic HTML describes the **meaning** of content, not just its appearance. Assistive technologies and search engines rely on this meaning.

- Use \`<header>\`, \`<nav>\`, \`<main>\`, and \`<footer>\` for page landmarks.
- Use headings in order: one \`<h1>\` per page, then \`<h2>\`, \`<h3>\`.
- Every image needs a meaningful \`alt\` attribute.
- Form inputs must be connected to a \`<label>\`.

This lesson includes a short sample video. Watch it, then mark the lesson complete.`,
          },
          {
            title: 'Responsive Layouts with CSS Grid',
            position: 3,
            kind: 'TEXT',
            estMinutes: 18,
            contentMd: `# Responsive Layouts with CSS Grid

CSS Grid lets you create two-dimensional layouts with rows and columns.

\`\`\`css
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1.5rem;
}
\`\`\`

## Why \`auto-fit\` matters

With \`repeat(auto-fit, minmax(240px, 1fr))\`, cards automatically wrap onto new rows when the screen becomes narrow. No media queries are required for the basic responsiveness.

## Practice

1. Create a container with four cards.
2. Resize the browser window from wide to narrow.
3. Notice how cards reflow from four columns to one.`,
          },
          {
            title: 'JavaScript Events & DOM Updates',
            position: 4,
            kind: 'TEXT',
            estMinutes: 20,
            contentMd: `# JavaScript Events & DOM Updates

Interactive pages respond to user events such as clicks, input changes, and form submissions.

\`\`\`js
const button = document.querySelector('#save');
const output = document.querySelector('#output');

button.addEventListener('click', () => {
  output.textContent = 'Saved at ' + new Date().toLocaleTimeString();
});
\`\`\`

## Best practices

- Keep state in JavaScript variables and render from state.
- Use event delegation for long lists.
- Always validate form data on the server as well as the client.

You now know the core building blocks of every web application.`,
          },
        ],
      },
    },
    include: { lessons: { orderBy: { position: 'asc' } } },
  });

  const pythonCourse = await prisma.course.create({
    data: {
      title: 'Python for Data Analysis',
      description:
        'Go from Python basics to cleaning, exploring, and visualising real datasets. Perfect for beginners who want practical data skills.',
      category: 'Data Science',
      level: 'Intermediate',
      published: true,
      authorId: mentor.id,
      lessons: {
        create: [
          {
            title: 'Python Lists, Dicts & Comprehensions',
            position: 1,
            kind: 'TEXT',
            estMinutes: 16,
            contentMd: `# Python Lists, Dicts & Comprehensions

Data analysis starts with organising data. Python gives you lists for ordered collections and dictionaries for key-value lookups.

\`\`\`python
scores = [{'name': 'Ada', 'score': 92}, {'name': 'Linus', 'score': 85}]
names = [row['name'] for row in scores if row['score'] >= 90]
print(names)  # ['Ada']
\`\`\`

## Summary

- Lists preserve order and allow duplicates.
- Dictionaries map unique keys to values.
- List comprehensions are concise and readable for transformations.`,
          },
          {
            title: 'Cleaning Data with pandas',
            position: 2,
            kind: 'TEXT',
            estMinutes: 22,
            contentMd: `# Cleaning Data with pandas

Real datasets are messy: missing values, wrong types, and duplicate rows are common.

\`\`\`python
import pandas as pd

df = pd.read_csv('sales.csv')
df.drop_duplicates(inplace=True)
df['price'] = pd.to_numeric(df['price'], errors='coerce')
df['price'] = df['price'].fillna(df['price'].median())
\`\`\`

## Checklist

1. Inspect shape, columns, and data types.
2. Handle missing values deliberately.
3. Remove duplicates.
4. Validate ranges and categories.`,
          },
          {
            title: 'Visualising Trends',
            position: 3,
            kind: 'VIDEO',
            estMinutes: 14,
            videoUrl:
              'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
            contentMd: `# Visualising Trends

A good chart answers a specific question. Before plotting, write down the question you want to answer.

- Use line charts for trends over time.
- Use bar charts to compare categories.
- Avoid pie charts when there are more than four slices.

The video walks through a simple monthly revenue chart and explains how to highlight the key insight.`,
          },
        ],
      },
    },
    include: { lessons: { orderBy: { position: 'asc' } } },
  });

  const algoCourse = await prisma.course.create({
    data: {
      title: 'Algorithms & Problem Solving',
      description:
        'Learn to think in algorithms. Master complexity analysis, arrays, hash maps, and recursion with hands-on exercises and quizzes.',
      category: 'Computer Science',
      level: 'Intermediate',
      published: true,
      authorId: mentor.id,
      lessons: {
        create: [
          {
            title: 'Big-O Notation',
            position: 1,
            kind: 'TEXT',
            estMinutes: 15,
            contentMd: `# Big-O Notation

Big-O describes how the running time or memory usage of an algorithm grows as the input size grows.

| Complexity | Example |
| --- | --- |
| O(1) | Hash map lookup |
| O(log n) | Binary search |
| O(n) | Single loop over an array |
| O(n log n) | Efficient sorting |
| O(n²) | Nested loops |

When we say an algorithm is O(n), we ignore constants and lower-order terms.`,
          },
          {
            title: 'Arrays, Hash Maps & Two Pointers',
            position: 2,
            kind: 'TEXT',
            estMinutes: 20,
            contentMd: `# Arrays, Hash Maps & Two Pointers

## Two Sum

Given an array of integers and a target, find two indices that add up to the target.

\`\`\`js
function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}
\`\`\`

This uses O(n) time and O(n) extra space by trading memory for speed.`,
          },
          {
            title: 'Recursion & Dynamic Programming',
            position: 3,
            kind: 'TEXT',
            estMinutes: 25,
            contentMd: `# Recursion & Dynamic Programming

Recursion solves a problem by solving smaller instances of the same problem. Dynamic programming stores those results so they are not recomputed.

\`\`\`js
const memo = new Map();
function fib(n) {
  if (n <= 1) return n;
  if (memo.has(n)) return memo.get(n);
  const value = fib(n - 1) + fib(n - 2);
  memo.set(n, value);
  return value;
}
\`\`\`

Without memoisation, \`fib(40)\` takes billions of calls. With memoisation, it takes 40.`,
          },
        ],
      },
    },
    include: { lessons: { orderBy: { position: 'asc' } } },
  });

  // Quizzes
  const webQuiz = await prisma.quiz.create({
    data: {
      courseId: webCourse.id,
      title: 'Web Foundations Checkpoint',
      passPercent: 70,
      questions: {
        create: [
          {
            position: 1,
            kind: 'SINGLE_CHOICE',
            prompt: 'What does DNS do when you visit a website?',
            optionsJson: JSON.stringify([
              'Styles the page',
              'Resolves a domain name to an IP address',
              'Stores cookies',
              'Compiles JavaScript',
            ]),
            correctJson: JSON.stringify([1]),
            explanation: 'DNS translates human-friendly domain names into IP addresses.',
          },
          {
            position: 2,
            kind: 'SINGLE_CHOICE',
            prompt: 'Which HTML element represents the main content of a page?',
            optionsJson: JSON.stringify(['<section>', '<main>', '<div>', '<article>']),
            correctJson: JSON.stringify([1]),
            explanation: '<main> is the landmark for the primary content of the document.',
          },
          {
            position: 3,
            kind: 'MULTIPLE_CHOICE',
            prompt: 'Which of the following are good accessibility practices?',
            optionsJson: JSON.stringify([
              'Provide alt text for meaningful images',
              'Use headings in a logical order',
              'Remove all form labels to save space',
              'Associate labels with form inputs',
            ]),
            correctJson: JSON.stringify([0, 1, 3]),
            explanation:
              'Meaningful alt text, logical headings, and associated labels all improve accessibility.',
          },
          {
            position: 4,
            kind: 'TRUE_FALSE',
            prompt: 'CSS Grid can create responsive card layouts without media queries.',
            optionsJson: JSON.stringify(['True', 'False']),
            correctJson: JSON.stringify([0]),
            explanation: 'auto-fit and minmax allow cards to wrap automatically.',
          },
        ],
      },
    },
  });

  const algoQuiz = await prisma.quiz.create({
    data: {
      courseId: algoCourse.id,
      title: 'Algorithms Knowledge Check',
      passPercent: 60,
      questions: {
        create: [
          {
            position: 1,
            kind: 'SINGLE_CHOICE',
            prompt: 'What is the time complexity of binary search?',
            optionsJson: JSON.stringify(['O(1)', 'O(log n)', 'O(n)', 'O(n²)']),
            correctJson: JSON.stringify([1]),
            explanation: 'Binary search halves the search space on every step.',
          },
          {
            position: 2,
            kind: 'SINGLE_CHOICE',
            prompt: 'Which data structure gives average O(1) lookups by key?',
            optionsJson: JSON.stringify(['Array', 'Hash map', 'Linked list', 'Stack']),
            correctJson: JSON.stringify([1]),
            explanation: 'Hash maps compute a bucket from the key in constant average time.',
          },
          {
            position: 3,
            kind: 'TRUE_FALSE',
            prompt: 'Memoisation reduces repeated work in recursive algorithms.',
            optionsJson: JSON.stringify(['True', 'False']),
            correctJson: JSON.stringify([0]),
            explanation: 'Caching previously computed results avoids recomputation.',
          },
        ],
      },
    },
  });

  // Enrollments and progress
  const webEnrollment = await prisma.enrollment.create({
    data: { userId: learner.id, courseId: webCourse.id },
  });
  await prisma.enrollment.create({ data: { userId: learner.id, courseId: pythonCourse.id } });
  await prisma.enrollment.create({ data: { userId: sarah.id, courseId: pythonCourse.id } });
  await prisma.enrollment.create({ data: { userId: sarah.id, courseId: webCourse.id } });

  await prisma.lessonProgress.createMany({
    data: [
      {
        userId: learner.id,
        lessonId: webCourse.lessons[0].id,
        completed: true,
        completedAt: new Date(),
        secondsSpent: 720,
      },
      {
        userId: learner.id,
        lessonId: webCourse.lessons[1].id,
        completed: true,
        completedAt: new Date(),
        secondsSpent: 900,
      },
      {
        userId: learner.id,
        lessonId: webCourse.lessons[2].id,
        completed: false,
        secondsSpent: 360,
      },
      {
        userId: learner.id,
        lessonId: pythonCourse.lessons[0].id,
        completed: true,
        completedAt: new Date(),
        secondsSpent: 960,
      },
    ],
  });

  await prisma.quizAttempt.create({
    data: {
      userId: learner.id,
      quizId: webQuiz.id,
      scorePercent: 75,
      correctCount: 3,
      totalCount: 4,
      answersJson: JSON.stringify({}),
    },
  });

  // Daily activity for the last 7 days
  const today = new Date();
  const activityRows: Array<{ userId: string; date: string; seconds: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];
    if (i === 0 || i === 1 || i === 2 || i === 4 || i === 5) {
      activityRows.push({
        userId: learner.id,
        date: dateStr,
        seconds: [1800, 2400, 1500, 0, 2100, 2700][i] +
          (i === 0 ? 900 : 0),
      });
    }
  }
  await prisma.dailyActivity.createMany({ data: activityRows });

  // Goals
  const inFiveDays = new Date();
  inFiveDays.setDate(inFiveDays.getDate() + 5);
  const inThreeWeeks = new Date();
  inThreeWeeks.setDate(inThreeWeeks.getDate() + 21);

  await prisma.goal.createMany({
    data: [
      {
        userId: learner.id,
        title: 'Complete the Web Foundations course',
        description: 'Finish all four lessons and pass the checkpoint quiz.',
        targetDate: inFiveDays,
        courseId: webCourse.id,
      },
      {
        userId: learner.id,
        title: 'Practice Python data cleaning',
        description: 'Complete the pandas lesson and take notes.',
        targetDate: inThreeWeeks,
        courseId: pythonCourse.id,
      },
    ],
  });

  // Notes
  await prisma.note.createMany({
    data: [
      {
        userId: learner.id,
        lessonId: webCourse.lessons[0].id,
        title: 'Request-response cycle',
        contentMd:
          'DNS resolves the domain -> browser sends HTTP request -> server responds with HTML -> browser requests assets.',
      },
      {
        userId: learner.id,
        lessonId: pythonCourse.lessons[0].id,
        title: 'List comprehension syntax',
        contentMd: '`[expression for item in iterable if condition]` — concise way to filter and transform lists.',
      },
    ],
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: learner.id,
        kind: 'WELCOME',
        title: 'Welcome to the Learning Platform!',
        body: 'Start by exploring the course catalog and enrolling in a course that interests you.',
        linkUrl: '/courses',
      },
      {
        userId: learner.id,
        kind: 'GOAL',
        title: 'Goal deadline approaching',
        body: 'Your goal “Complete the Web Foundations course” is due in 5 days.',
        linkUrl: '/goals',
      },
      {
        userId: learner.id,
        kind: 'COURSE',
        title: 'New quiz available',
        body: 'The Web Foundations Checkpoint quiz is ready. Test your knowledge!',
        linkUrl: `/quizzes/${webQuiz.id}`,
      },
      {
        userId: learner.id,
        kind: 'MENTOR',
        title: 'Mentor Q&A',
        body: 'Dr. Amina Benali is available to answer your questions.',
        linkUrl: '/mentor-qa',
      },
    ],
  });

  // Mentor Q&A
  await prisma.mentorQuestion.create({
    data: {
      askerId: learner.id,
      courseId: webCourse.id,
      lessonId: webCourse.lessons[2].id,
      title: 'When should I use CSS Grid vs Flexbox?',
      body: 'I understand Grid is two-dimensional, but is it okay to use Grid for navigation bars too?',
      status: 'OPEN',
    },
  });

  // Study room with messages
  const studyRoom = await prisma.room.create({
    data: {
      kind: 'STUDY',
      name: 'Algorithms Study Group',
      joinCode: 'STUDY1',
      createdById: mentor.id,
      members: {
        create: [
          { userId: mentor.id, role: 'admin', lastReadAt: new Date() },
          { userId: learner.id, role: 'member', lastReadAt: new Date() },
          { userId: sarah.id, role: 'member' },
        ],
      },
      messages: {
        create: [
          {
            senderId: mentor.id,
            body: 'Welcome to the Algorithms Study Group! Post your questions here.',
          },
          {
            senderId: learner.id,
            body: 'Thanks! I just finished the Big-O lesson and I am starting the two pointers lesson.',
          },
          {
            senderId: mentor.id,
            body: 'Great progress. Remember: hash maps trade a little memory for a big speedup.',
          },
        ],
      },
    },
  });

  // Direct chat between learner and mentor
  const directKey = Buffer.from([learner.id, mentor.id].sort().join(':')).toString('base64');
  const directRoom = await prisma.room.create({
    data: {
      kind: 'DIRECT',
      directKey,
      createdById: learner.id,
      members: {
        create: [
          { userId: learner.id, role: 'member', lastReadAt: new Date() },
          { userId: mentor.id, role: 'member', lastReadAt: new Date() },
        ],
      },
      messages: {
        create: [
          {
            senderId: learner.id,
            body: 'Hi Dr. Benali, do you have office hours this week?',
          },
          {
            senderId: mentor.id,
            body: 'Hi Youssef! Yes, Thursday at 3 PM UTC. Feel free to send your questions before then.',
          },
        ],
      },
    },
  });

  console.log('Seed complete:');
  console.log(`  Users: admin@test.com, mentor@test.com, learner@test.com, sarah@test.com (password Demo@1234)`);
  console.log(`  Courses: ${webCourse.title}, ${pythonCourse.title}, ${algoCourse.title}`);
  console.log(`  Quiz IDs: web=${webQuiz.id}, algorithms=${algoQuiz.id}`);
  console.log(`  Rooms: ${studyRoom.name} (code STUDY1), direct=${directRoom.id}`);
  console.log(`  Learner enrollment: ${webEnrollment.id}`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
