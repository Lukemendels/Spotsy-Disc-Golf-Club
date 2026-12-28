import React from "react";
import { useAuth } from "../context/AuthContext";
import { MemberLeagueDemo } from "../components/MemberLeagueDemo";
import { LeagueOperationsDemo } from "../components/LeagueOperationsDemo";

export const ClubOpsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  return isAdmin ? <LeagueOperationsDemo /> : <MemberLeagueDemo />;
};
