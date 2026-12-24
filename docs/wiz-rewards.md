# WizBattle Meat Packs

Signed-in players can earn Slime City Meat Packs in a match hosted by Holodeck's room service. In the WizBattle setup, open a hosted table; it can contain one human and bots. Browser-only practice does not claim account rewards. Leave the match, lose a network connection, or do not play during a round and that round does not pay. Losing while actively playing still counts. Ending a match early is not a final-round bonus.

A completed round earns one voucher, and the actual match-winning round earns one additional voucher. Kind Robots enforces ten vouchers per UTC award day and deduplicates receipts. Vouchers are banked, then redeemed in Slime City's Meat Pack shop after its existing five-win unlock. Vouchers are used before Meat and free duplicates cannot generate a Meat refund.

The bridge is off by default. The room-service process and Kind Robots' private server must be provisioned with the same dedicated WIZBATTLE_REWARD_TOKEN (32 to 256 URL-safe non-space characters); never reuse a player or admin token. The room client never receives this credential. The configured HTTPS Kind Robots origin must serve the paired API. Deploy and configure both sides separately; a code merge alone does not enable rewards.

The room service writes bounded-age receipts under its private data root and retries failures after restarts. Stored receipt data contains only the account number, server match UUID, round, final flag, and completion time. No credentials, player input, or room details are written there. Receipts expire after 48 hours.
