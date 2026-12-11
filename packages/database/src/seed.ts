import '../scripts/env.mjs';
import { prisma } from './index';

// bcrypt hashes for the documented demo credentials. Kept in sync on reseed so
// `pnpm db:seed` repairs accounts created from older placeholder hashes.
const DEMO_PASSWORDS = {
  admin: '$2a$12$rF66dxWhUSZLU126jxLGKe5yqUklJGlgQ2nXcr/Skrh05898Nl5vO', // Admin123!
  moderator: '$2a$12$ZLwYzmaIPQIPAcHChqyKmOViio2JLCiRegdkdEQeKOb8hkmyW1XM.', // Moderator123!
  user: '$2a$12$LeVQ4KqoUPeDtRmty60w3u.3VZACD3yDdgoAo4dTpQhxiDv3Fxq62', // User123!
} as const;

async function main() {
  console.log('Seeding database...');

  // Create admin user (password: Admin123!)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@lumora.app' },
    update: {
      password: DEMO_PASSWORDS.admin,
      role: 'ADMIN',
      emailVerified: true,
    },
    create: {
      email: 'admin@lumora.app',
      name: 'Admin User',
      password: DEMO_PASSWORDS.admin,
      role: 'ADMIN',
      subscription: 'ENTERPRISE',
      emailVerified: true,
    },
  });
  console.log('Created admin user:', admin.email);

  // Create moderator user (password: Moderator123!)
  const moderator = await prisma.user.upsert({
    where: { email: 'moderator@lumora.app' },
    update: {
      password: DEMO_PASSWORDS.moderator,
      role: 'MODERATOR',
      emailVerified: true,
    },
    create: {
      email: 'moderator@lumora.app',
      name: 'Moderator User',
      password: DEMO_PASSWORDS.moderator,
      role: 'MODERATOR',
      subscription: 'PRO',
      emailVerified: true,
    },
  });
  console.log('Created moderator user:', moderator.email);

  // Create regular user (password: User123!)
  const user = await prisma.user.upsert({
    where: { email: 'user@lumora.app' },
    update: {
      password: DEMO_PASSWORDS.user,
      role: 'USER',
      emailVerified: true,
    },
    create: {
      email: 'user@lumora.app',
      name: 'Regular User',
      password: DEMO_PASSWORDS.user,
      role: 'USER',
      subscription: 'FREE',
      emailVerified: true,
    },
  });
  console.log('Created regular user:', user.email);

  // Create sample blog tags
  const tags = ['Technology', 'Design', 'Development', 'Productivity'];
  for (const tagName of tags) {
    const tag = await prisma.blogTag.upsert({
      where: { slug: tagName.toLowerCase() },
      update: {},
      create: {
        name: tagName,
        slug: tagName.toLowerCase(),
      },
    });
    console.log('Created tag:', tag.name);
  }

  // Create sample blog posts
  const samplePosts = [
    {
      title: 'Welcome to Lumora',
      slug: 'welcome-to-lumora',
      excerpt: 'Your journey to clarity starts here',
      content: '<p>This is the first post on Lumora...</p>',
      status: 'PUBLISHED' as const,
      authorId: admin.id,
    },
    {
      title: 'Getting Started Guide',
      slug: 'getting-started-guide',
      excerpt: 'Learn how to use Lumora effectively',
      content: '<p>Here is your guide to getting started...</p>',
      status: 'PUBLISHED' as const,
      authorId: user.id,
    },
  ];

  for (const post of samplePosts) {
    const existing = await prisma.blogPost.findUnique({ where: { slug: post.slug } });
    if (!existing) {
      await prisma.blogPost.create({
        data: {
          ...post,
          publishedAt: new Date(),
          tags: {
            create: [{ tag: { connect: { slug: 'technology' } } }],
          },
        },
      });
      console.log('Created post:', post.title);
    }
  }

  // Create default settings
  const settings = [
    { key: 'app_name', value: 'Lumora' },
    { key: 'max_file_size', value: '52428800' },
    { key: 'allowed_file_types', value: 'image/*,video/*,application/pdf' },
  ];

  for (const setting of settings) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
    console.log('Created setting:', setting.key);
  }

  console.log('Seed completed!');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });