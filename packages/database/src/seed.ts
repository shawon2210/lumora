import '../scripts/env.mjs';
import { prisma } from './index';

async function main() {
  console.log('Seeding database...');

  // Create admin user (password: Admin123!)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@lumora.app' },
    update: {
      password: '$2a$12$yn86b.EWwdyxkizLcysIU.aEkmzzZwcNEvguOQfFMVBh9t/fPREsK', // 'Admin123!'
      role: 'ADMIN',
      subscription: 'ENTERPRISE',
      emailVerified: true,
    },
    create: {
      email: 'admin@lumora.app',
      name: 'Admin User',
      password: '$2a$12$yn86b.EWwdyxkizLcysIU.aEkmzzZwcNEvguOQfFMVBh9t/fPREsK', // 'Admin123!'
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
      password: '$2a$12$AU/ROm8Vk5Q8YwNtSz642.PSHle2C/aMZiy.b6AddrRswhD1jCNHm', // 'Moderator123!'
      role: 'MODERATOR',
      subscription: 'PRO',
      emailVerified: true,
    },
    create: {
      email: 'moderator@lumora.app',
      name: 'Moderator User',
      password: '$2a$12$AU/ROm8Vk5Q8YwNtSz642.PSHle2C/aMZiy.b6AddrRswhD1jCNHm', // 'Moderator123!'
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
      password: '$2a$12$pzXzYmsqj6/v7BcMVo5wTuUDI18E2GfOxzbxKScSrizXKNhpNKJnO', // 'User123!'
      role: 'USER',
      subscription: 'FREE',
      emailVerified: true,
    },
    create: {
      email: 'user@lumora.app',
      name: 'Regular User',
      password: '$2a$12$pzXzYmsqj6/v7BcMVo5wTuUDI18E2GfOxzbxKScSrizXKNhpNKJnO', // 'User123!'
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

  // Create sample blog posts covering every editorial workflow state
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
    {
      title: 'Designing for Calm',
      slug: 'designing-for-calm',
      excerpt: 'How intentional interfaces reduce cognitive load',
      content: '<p>A draft exploring calm, focused product design...</p>',
      status: 'IN_REVIEW' as const,
      authorId: user.id,
      reviewedById: moderator.id,
      reviewedAt: new Date(),
    },
    {
      title: 'The Cost of Constant Connectivity',
      slug: 'the-cost-of-constant-connectivity',
      excerpt: 'What always-on culture does to deep work',
      content: '<p>An essay on attention, boundaries, and sustainable focus...</p>',
      status: 'REQUEST_CHANGES' as const,
      authorId: user.id,
      reviewedById: moderator.id,
      reviewedAt: new Date(),
      reviewReason: 'Please add supporting sources and tighten the introduction.',
    },
    {
      title: 'Legacy Roadmap',
      slug: 'legacy-roadmap',
      excerpt: 'An archived snapshot of our original product roadmap',
      content: '<p>This roadmap has been superseded and is kept for reference only.</p>',
      status: 'ARCHIVED' as const,
      authorId: admin.id,
      reviewedById: admin.id,
      reviewedAt: new Date(),
      reviewReason: 'Superseded by the current public roadmap.',
    },
  ];

  for (const post of samplePosts) {
    const existing = await prisma.blogPost.findUnique({ where: { slug: post.slug } });
    if (!existing) {
      await prisma.blogPost.create({
        data: {
          ...post,
          publishedAt: post.status === 'PUBLISHED' ? new Date() : null,
          tags: {
            create: [{ tag: { connect: { slug: 'development' } } }],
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