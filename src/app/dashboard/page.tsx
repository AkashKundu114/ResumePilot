import { currentUser } from '@clerk/nextjs/server';
import DashboardClient from './dashboard-client';

export default async function DashboardPage() {
  const user = await currentUser();
  return <DashboardClient email={user?.emailAddresses?.[0]?.emailAddress ?? ''} />;
}
