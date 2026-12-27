export type CategoryType = "League" | "Tournament" | "Beginner" | "Meeting" | "Workday" | "Closure";

export interface Event {
  id: string;
  title: string;
  category: CategoryType;
  courseId: string;
  layout?: string;
  startDateTime: string; // ISO string for robust date parsing & display
  description: string;
  isOfficial: boolean;
  isDemo?: boolean;
  officialUrl?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface Course {
  id: string;
  name: string;
  location: string;
  layouts: string[];
  difficulty: "Beginner" | "Intermediate" | "Advanced" | "Pro";
  beginnerFriendly: boolean;
  accessFees: string;
  directionsUrl: string;
  sourceUrl?: string;
  notes?: string;
  holes?: number;
  image?: string;
}

export interface Round {
  id: string;
  courseId: string;
  layout: string;
  teeTime: string; // ISO string
  organizerId: string;
  organizerName: string;
  maxCapacity: number;
  participantIds: string[];
  participantNames?: Record<string, string>;
  pace: "Relaxed" | "Standard" | "Fast";
  isBeginnerFriendly: boolean;
  notes: string;
  status: "open" | "full" | "cancelled" | "completed";
  createdAt?: string;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string; // ISO string
}

export interface UserProfile {
  uid: string;
  displayName: string;
  preferredCourse: string;
  experienceLevel: "Novice" | "Intermediate" | "Advanced" | "Pro";
  role: "user" | "moderator" | "club_admin";
  createdAt: string;
  updatedAt?: string;
}

export interface Officer {
  id: string;
  name: string;
  roleTitle: "President" | "Vice President" | "Treasurer" | "Board Member";
  bio: string;
  contactChannel: string;
  avatar?: string;
}

export interface BeginnerSignup {
  id?: string;
  uid?: string;
  name: string;
  email: string;
  experience: string;
  interest: string;
  createdAt: string;
}

export interface AnnouncementSubscription {
  id?: string;
  uid?: string;
  email: string;
  createdAt: string;
}

export interface FacebookPost {
  id: string;
  url: string;
  created_at: string;
  text: string;
  reactions: number;
  comments: number;
}

export interface FacebookActivityFeed {
  group: string;
  group_url: string;
  updated_at: string;
  posts: FacebookPost[];
}
