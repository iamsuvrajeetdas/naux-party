import { useId } from "react";
import type { SetPlan } from "./set-note";

type Props = {
  plan: SetPlan;
  songs: Map<string, { title: string; artist: string }>;
};

export function SetSummary({ plan, songs }: Props) {
  const titleId = useId(); // unique per instance, so several summaries can share a page
  const listed = plan.songIds.filter((id) => songs.has(id)); // skip ids no longer in the catalog
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="text-3xl font-bold">
        Your set
      </h2>
      <p className="mt-2 text-lg text-white/60">
        {listed.length} {listed.length === 1 ? "song" : "songs"}
      </p>
      {plan.note && <p className="mt-2 text-lg text-lime-400">{plan.note}</p>}
      <ol className="mt-4 space-y-2">
        {listed.map((id) => {
          const song = songs.get(id)!;
          return (
            <li key={id}>
              <span className="font-medium">{song.title}</span>
              <span className="text-white/55">
                {" · "}
                {song.artist}
                {plan.closeMatches.has(id) && <span className="text-lime-400"> · close match</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
