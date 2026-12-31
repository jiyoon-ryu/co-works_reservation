import { Link } from "react-router";
import { addDays } from "../domain/time";
import { Icon } from "../ui/Icon";

export const DayNav = ({ date }: { readonly date: string }) => (
  <div className="ggroup">
    <Link to={`/day/${addDays(date, -1)}`} aria-label="전날">
      <Icon name="chevL" />
    </Link>
    <Link to={`/day/${addDays(date, 1)}`} aria-label="다음 날">
      <Icon name="chevR" />
    </Link>
  </div>
);
