import { prisma } from "./prisma";

async function clearDemoData() {
  const intervals = await prisma.playbackInterval.deleteMany();
  const events = await prisma.playbackEvent.deleteMany();
  const sessions = await prisma.session.deleteMany();
  const visitors = await prisma.visitor.deleteMany();
  const invitations = await prisma.invitation.deleteMany();

  console.log("SUCCESSFULLY PURGED ALL DEMO DATA:");
  console.log(`- Intervals removed: ${intervals.count}`);
  console.log(`- Events removed: ${events.count}`);
  console.log(`- Sessions removed: ${sessions.count}`);
  console.log(`- Visitors removed: ${visitors.count}`);
  console.log(`- Invitations removed: ${invitations.count}`);
}

clearDemoData()
  .catch((err) => {
    console.error("Purge error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
