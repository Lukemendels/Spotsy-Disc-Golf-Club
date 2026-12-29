import { link, localDate } from "../lib/clubhouse";
import React from "react";
import { type Photo, useCoursePhotos } from "../lib/coursePhotos";
import { Course, Event } from "../types";
import { MapPin, ExternalLink, Camera, Calendar, Layers, Compass, ChevronDown } from "lucide-react";

interface CoursesPageProps {
  courses: Course[];
  events: Event[];
  selected?: string;
}

// Only ship approved course photos. Missing images leave no empty banner or network request.
const covers = import.meta.glob<string>("../assets/courses/*.{jpg,webp}", {
  eager: true,
  import: "default",
});

function CourseCover({ course, photo }: { course: Course; photo?: Photo }) {
  const [failed, setFailed] = React.useState<string>();
  const path = "../assets/courses/" + course.id;
  const fallback = covers[path + ".webp"] || covers[path + ".jpg"];
  const src = photo && photo.jpeg !== failed ? "data:image/jpeg;base64," + photo.jpeg : fallback;
  if (!src) return null;
  const featured = src !== fallback && photo;
  return (
    <figure>
      <img
        className="aspect-video w-full object-cover"
        src={src}
        alt={(featured && featured.description) || course.name}
        loading="lazy"
        onError={() => featured && setFailed(featured.jpeg)}
      />
      {featured && featured.credit && (
        <figcaption className="px-5 pt-2 text-xs text-slate-600 break-words">Photo by {featured.credit}</figcaption>
      )}
    </figure>
  );
}

export const CoursesPage: React.FC<CoursesPageProps> = ({ courses, events, selected }) => {
  const { photos } = useCoursePhotos(courses);
  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl text-white shadow-xl">
        <div className="flex items-center gap-1.5 text-green-400 text-xs font-bold uppercase tracking-wider mb-1">
          <Compass className="w-4 h-4 shrink-0" /> Fredericksburg · Spotsylvania · Stafford Area
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Local Disc Golf Courses</h1>
        <p className="text-sm text-slate-300 mt-1">Find a layout, check access and get directions.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {[...courses]
          .sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
          .map((course) => {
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
                <CourseCover course={course} photo={photos[course.id]} />
                <div className="p-5 flex-1 space-y-4">
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-slate-600">
                      {course.holes && <span className="text-green-800">{course.holes} holes</span>}
                      <span>· {course.difficulty}</span>
                      {course.beginnerFriendly && <span>· Beginner friendly</span>}
                    </p>
                    <h2 className="mt-1.5 text-lg leading-snug font-extrabold">
                      <a href={link("courses", course.id)}>{course.name}</a>
                    </h2>
                    <p className="mt-1 text-sm leading-snug text-slate-600">{course.location}</p>
                  </div>
                  <p
                    className={`rounded-lg px-3 py-2 text-sm font-semibold ${isRestricted ? "bg-amber-50 text-amber-950" : "bg-green-50 text-green-900"}`}
                  >
                    {course.accessFees}
                  </p>
                  {course.notes && <p className="text-sm text-slate-600">{course.notes}</p>}
                  {courseEvents.map((e) => (
                    <a className="flex gap-2 textlink text-sm" key={e.id} href={link("play", e.id)}>
                      <Calendar className="size-4 shrink-0" />
                      {e.category === "Closure" ? "Alert · " : ""}
                      {e.title} · {localDate(e.startDateTime)}
                    </a>
                  ))}
                  <a className="textlink text-sm block" href={link("courses", course.id)}>
                    Course link →
                  </a>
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
