import { IsInt, IsUUID, Max, Min } from 'class-validator';

export class IssueOfflineGrantDto {
  @IsUUID()
  deviceId: string;

  // Desired total for this device for the current business month.
  @IsInt()
  @Min(1)
  @Max(1000)
  slots: number;
}
