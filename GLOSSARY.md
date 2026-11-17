# Ripple

A social website where signed-in Users share Posts, follow each other, and react with Likes and Comments. "Ripple" is the product name only; it is never a name for content.

## Language

**User**:
A person who can sign in to Ripple.
_Avoid_: Account, member

**Guest**:
A User created on demand so a visitor can try Ripple without registering. Each visitor gets their own Guest. A Guest's session expires after a day and can never be resumed, but the Guest and everything it created remain. Guests are not listed in the Users index.
_Avoid_: Demo account, anonymous user

**Username**:
The unique, immutable identifier a User signs in with.
_Avoid_: Handle, login name

**Profile**:
The public face of a User: display name, bio, and avatar, shown on their profile page alongside their Posts and follower/following counts.
_Avoid_: Account settings, user info

**Post**:
A short piece of content authored by one User: text (up to 280 characters), an image, or both. Visible to every signed-in User. Can be deleted by its author but never edited. Its image may later be removed to free up space; the Post remains and shows that its image was removed.
_Avoid_: Ripple, tweet, status, update

**Comment**:
A short text reply (up to 280 characters) by a User on a Post. Comments form a flat list (no replies to Comments) and can be Liked. Can be deleted by its author but never edited.
_Avoid_: Reply

**Like**:
A User's endorsement of a Post or a Comment. At most one per User per Post or Comment; can be removed.
_Avoid_: Reaction, upvote, favourite

**Follow Request**:
A pending ask from one User to follow another. The recipient accepts (creating a Follow) or declines it.
_Avoid_: Friend request

**Follow**:
A one-way relationship: the follower sees the followee's Posts in their Feed. Not mutual; exists only after the followee accepted a Follow Request. Ends when the follower unfollows or the followee removes the follower. Affects only the Feed, never who may see a Post.
_Avoid_: Friendship, subscription

**Feed**:
A newest-first stream of Posts. There are two: the Following Feed and the Discover Feed.
_Avoid_: Timeline, home, posts index

**Following Feed**:
The Feed of Posts by the current User and the Users they Follow.
_Avoid_: Home feed, friends feed

**Discover Feed**:
The Feed of Posts by Users the current User does not Follow (excluding their own), for finding new accounts.
_Avoid_: Explore, For You, random feed
