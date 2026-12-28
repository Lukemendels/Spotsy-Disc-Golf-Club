import React from "react";
import { Course, Event } from "../types";
import { MapPin, ExternalLink, Camera, Calendar, Layers, Compass, ChevronDown } from "lucide-react";

interface CoursesPageProps {
  courses: Course[];
  events: Event[];
  onNavigateToEvents?: () => void;
}

// Only ship approved course photos. Missing images leave no empty banner or network request.
const covers = import.meta.glob<string>("../assets/courses/*.{jpg,webp}", {
  eager: true,
  import: "default",
});

function CourseCover({ course }: { course: Course }) {
  const [failed, setFailed] = React.useState(false);
  const path = "../assets/courses/" + course.id;
  const src = covers[path + ".webp"] || covers[path + ".jpg"];
  if (!src || failed) return null;
  return (
    <img
      className="aspect-video w-full object-cover"
      src={src}
      alt={course.name}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export const CoursesPage: React.FC<CoursesPageProps> = ({ courses, events }) => {
  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl text-white shadow-xl">
        <div className="flex items-center gap-1.5 text-green-400 text-xs font-bold uppercase tracking-wider mb-1">
          <Compass className="w-4 h-4 shrink-0" /> Fredericksburg · Spotsylvania · Stafford Area
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Local Disc Golf Courses</h1>
        <p className="text-sm text-slate-300 mt-1">
          Check UDisc for photos, current layouts and course conditions before you go.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {courses.map((course) => {
          const courseEvents = events.filter(
            (event) =>
              event.courseId === course.id && new Date(event.startDateTime).getTime() > Date.now() - 86400000,
          );
          const isRestricted = /private|permission|resort|\$10|contact/i.test(course.accessFees);
          const gallery = course.sourceUrl && new URL("photos", course.sourceUrl + "/").href;

          return (
            <article
              key={course.id}
              className="min-w-0 bg-white border border-slate-200 rounded-2xl card-shadow flex flex-col overflow-hidden text-slate-900"
            >
              <CourseCover course={course} />
              <div className="p-5 flex-1 space-y-4">
                <div>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-slate-600">
                    {course.holes && <span className="text-green-800">{course.holes} holes</span>}
                    <span>· {course.difficulty}</span>
                    {course.beginnerFriendly && <span>· Beginner friendly</span>}
                  </p>
                  <h2 className="mt-1.5 text-lg leading-snug font-extrabold">{course.name}</h2>
                  <p className="mt-1 text-sm leading-snug text-slate-600">{course.location}</p>
                </div>
                <p
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${isRestricted ? "bg-amber-50 text-amber-950" : "bg-green-50 text-green-900"}`}
                >
                  {course.accessFees}
                </p>
                {course.notes && <p className="text-sm text-slate-600">{course.notes}</p>}
                {courseEvents.length > 0 && (
                  <p className="flex items-center gap-2 text-sm font-semibold text-green-800">
                    <Calendar className="size-4 shrink-0" /> {courseEvents[0].title}
                  </p>
                )}
              </div>
              <details className="group mx-5 border-t border-slate-200">
                <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-sm font-semibold text-slate-700">
                  <Layers className="size-4" /> Layouts ({course.layouts.length})
                  <ChevronDown className="ml-auto size-4 group-open:rotate-180" />
                </summary>
                <ul className="list-disc space-y-1 pb-4 pl-5 text-sm text-slate-600 marker:text-green-700">
                  {course.layouts.map((layout) => (
                    <li key={layout}>{layout}</li>
                  ))}
                </ul>
              </details>
              <div className="flex flex-wrap gap-2 px-5 pb-5 text-xs font-bold">
                {gallery && (
                  <a
                    href={gallery}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={course.name + " photos on UDisc"}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-green-700 px-2 text-white hover:bg-green-800"
                  >
                    <Camera className="size-4" /> Photos
                  </a>
                )}
                <a
                  href={course.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={"Directions to " + course.name}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 px-2 hover:bg-slate-50"
                >
                  <MapPin className="size-4 text-green-700" /> Directions
                </a>
                {course.sourceUrl && (
                  <a
                    href={course.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={course.name + " on UDisc"}
                    className="inline-flex min-h-11 items-center justify-center gap-1 px-1 text-green-800 hover:underline"
                  >
                    UDisc <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
