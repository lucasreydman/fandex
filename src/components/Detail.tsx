import { theirs } from "@/lib/share";
import type { Side } from "@/lib/side";
import type { Team } from "@/lib/types";
import { HeatLegend, HockeyNote, Tape } from "./Tape";
import { Logo } from "./ui";

/** Why the number is what it is: the story, and every season of every team. */
export function Detail({ side, title, alone, yours }: { side: Side; title: string; alone: boolean; yours: boolean }) {
  const say = (s: string) => (yours ? s : theirs(s));
  const stats = [["Titles", side.titles], ["Finals lost", side.finalsLost], ["Great seasons", side.elite], ["Awful seasons", side.dud]] as const;
  return (
    <section aria-label={title} className="mt-6 rounded-[16px] border border-line bg-card p-6 md:p-10">
      {!alone && <h2 className="mb-4 text-[20px] font-medium leading-7 text-ink">{title}</h2>}
      <div className="grid gap-3 text-pretty text-[17px] leading-6 text-ink">
        {side.story.map((l) => <p key={l}>{say(l)}</p>)}
      </div>
      {side.leftOut.map((l) => <p key={l} className="mt-3 text-[13px] leading-5 text-ink-2">{l}</p>)}
      {alone && (
        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-6 sm:grid-cols-4">
          {stats.map(([name, value]) => (
            <div key={name}>
              <dt className="text-[13px] leading-5 text-ink-2">{name}</dt>
              <dd className="display mt-1 text-[36px] text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
        <h3 className="text-[15px] font-medium text-ink">Season by season</h3>
        <HeatLegend />
      </div>
      <ul className="mt-4 grid gap-5">
        {side.teams.map(({ team, place, line, series }) => (
          <li key={team.key}>
            <div className="flex items-center gap-3">
              <Logo team={team as Team} size={36} />
              <div className="min-w-0">
                <div className="text-[15px] leading-5 text-ink">{team.name}</div>
                <div className="text-[13px] leading-[18px] text-ink-2">{say(line)}</div>
                <div className="num text-[12px] leading-4 text-ink-3">{place}</div>
              </div>
            </div>
            <Tape league={team.league} series={series} first={side.first} last={side.last} />
          </li>
        ))}
      </ul>
      <HockeyNote leagues={side.teams.map((t) => t.team.league)} />
    </section>
  );
}
