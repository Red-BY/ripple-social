# Follows shape the Feed, not visibility

Following requires an accepted Follow Request, yet every Post and Profile is visible to any signed-in User. The approval step only controls whose Posts appear in a User's Feed. We rejected private accounts (Posts visible only to approved followers) because they would put a viewer-permission check on every Post, Comment, and Like query for a feature the product doesn't need. Don't "fix" this by gating profile pages on Follow status without revisiting this decision.
