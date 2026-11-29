import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export default function LandingTrajectoryChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={210}>
      <AreaChart
        data={data}
        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
      >
        <defs>
          <linearGradient id="goldAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#ECC876" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#C9A24B" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="session"
          stroke="#5E5A53"
          fontSize={11}
          tickLine={false}
          axisLine={{ stroke: "#26262A" }}
        />
        <YAxis
          domain={[50, 100]}
          stroke="#5E5A53"
          fontSize={11}
          tickLine={false}
          axisLine={{ stroke: "#26262A" }}
        />
        <Tooltip
          contentStyle={{
            background: "#141416",
            border: "1px solid rgba(201, 162, 75, 0.4)",
            borderRadius: "8px",
            color: "#FFFFFF",
            fontSize: "12px",
          }}
          itemStyle={{ color: "#ECC876" }}
        />
        <Area
          type="monotone"
          dataKey="score"
          stroke="#ECC876"
          strokeWidth={2.5}
          fillOpacity={1}
          fill="url(#goldAreaGrad)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
