import TeamPage from '@/pages/TeamPage';
import CoreTeamFunding from '@/components/funding/CoreTeamFunding';

// Public Core Team page (footer link "Core Team"): approved Core Team members from Become a Member requests, and the
// Monthly Funding section where Core Team members pay their NPSI Funding contribution.
export default function CoreTeam() {
  return <TeamPage sectionKey="CORE_TEAM" extra={<CoreTeamFunding />} />;
}
