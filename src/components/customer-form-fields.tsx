"use client";

import { useState } from "react";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { ageFromDobInput } from "@/lib/age";
import { cn } from "@/lib/format";

export function CustomerFormFields({
  defaultName = "",
  defaultPhone = "",
  defaultAge = "",
  defaultDob = "",
  defaultGender = "UNSPECIFIED",
  defaultAddress = "",
  defaultNotes = "",
  layout = "stack",
}: {
  defaultName?: string;
  defaultPhone?: string;
  defaultAge?: string;
  defaultDob?: string;
  defaultGender?: string;
  defaultAddress?: string;
  defaultNotes?: string;
  layout?: "stack" | "wide" | "dialog";
}) {
  const [dob, setDob] = useState(defaultDob);
  const [age, setAge] = useState(defaultAge);
  const dobLocksAge = Boolean(dob);
  const wide = layout === "wide";
  const dialog = layout === "dialog";

  return (
    <div
      className={cn(
        wide
          ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          : dialog
            ? "grid gap-3 sm:grid-cols-2"
            : "space-y-3",
      )}
    >
      <div>
        <Label htmlFor="name">Full name</Label>
        <Input id="name" name="name" required defaultValue={defaultName} />
      </div>
      <div>
        <Label htmlFor="phone">Phone</Label>
        <Input id="phone" name="phone" defaultValue={defaultPhone} />
      </div>
      <div>
        <Label htmlFor="age">Age</Label>
        <Input
          id="age"
          type="number"
          min="0"
          step="1"
          value={age}
          disabled={dobLocksAge}
          onChange={(e) => setAge(e.target.value)}
        />
        <input type="hidden" name="age" value={age} />
      </div>
      <div>
        <Label htmlFor="dateOfBirth">Date of birth</Label>
        <Input
          id="dateOfBirth"
          name="dateOfBirth"
          type="date"
          value={dob}
          onChange={(e) => {
            const next = e.target.value;
            setDob(next);
            if (next) {
              const calculated = ageFromDobInput(next);
              setAge(calculated === null ? "" : String(calculated));
            }
          }}
        />
      </div>
      <div>
        <Label htmlFor="gender">Gender</Label>
        <Select id="gender" name="gender" defaultValue={defaultGender}>
          <option value="UNSPECIFIED">Unspecified</option>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
        </Select>
      </div>
      <div className={wide ? "sm:col-span-2 lg:col-span-1 xl:col-span-2" : undefined}>
        <Label htmlFor="address">Address</Label>
        <Input id="address" name="address" defaultValue={defaultAddress} />
      </div>
      <div
        className={
          wide ? "sm:col-span-2 lg:col-span-3 xl:col-span-4" : dialog ? "sm:col-span-2" : undefined
        }
      >
        <Label htmlFor="notes">Notes</Label>
        <TextArea id="notes" name="notes" rows={3} defaultValue={defaultNotes} />
      </div>
    </div>
  );
}
