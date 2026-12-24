"use client";

import { useState } from "react";
import { Input, Label, Select } from "@/components/ui/input";

type PlanType = "DURATION" | "SESSIONS";

export function PlanTermsFields({
  defaultPlanType = "DURATION",
  defaultSessions = 10,
  defaultDuration = 30,
  defaultUnit = "DAY",
}: {
  defaultPlanType?: PlanType;
  defaultSessions?: number;
  defaultDuration?: number;
  defaultUnit?: string;
}) {
  const [planType, setPlanType] = useState<PlanType>(defaultPlanType);

  return (
    <>
      <div>
        <Label htmlFor="planType">Plan by</Label>
        <Select
          id="planType"
          name="planType"
          value={planType}
          onChange={(e) => setPlanType(e.target.value === "SESSIONS" ? "SESSIONS" : "DURATION")}
        >
          <option value="DURATION">Duration</option>
          <option value="SESSIONS">Sessions</option>
        </Select>
      </div>
      {planType === "SESSIONS" ? (
        <div>
          <Label htmlFor="sessionsCount">Sessions</Label>
          <Input
            id="sessionsCount"
            name="sessionsCount"
            type="number"
            min={1}
            step={1}
            required
            defaultValue={defaultSessions > 0 ? defaultSessions : 10}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="durationDays">Duration</Label>
            <Input
              id="durationDays"
              name="durationDays"
              type="number"
              min={1}
              step={1}
              required
              defaultValue={defaultDuration}
            />
          </div>
          <div>
            <Label htmlFor="durationUnit">Unit</Label>
            <Select id="durationUnit" name="durationUnit" defaultValue={defaultUnit}>
              <option value="HOUR">Hour</option>
              <option value="DAY">Day</option>
              <option value="WEEK">Week</option>
              <option value="MONTH">Month</option>
              <option value="YEAR">Year</option>
            </Select>
          </div>
        </div>
      )}
    </>
  );
}
