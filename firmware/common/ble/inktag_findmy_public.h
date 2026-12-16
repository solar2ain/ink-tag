#ifndef INKTAG_FINDMY_PUBLIC_H
#define INKTAG_FINDMY_PUBLIC_H

#include <stdbool.h>
#include <stdint.h>

#define INKTAG_FINDMY_PUBLIC_VERSION 1u
#define INKTAG_FINDMY_PUBLIC_K_BYTES 16u
#define INKTAG_FINDMY_PUBLIC_POINT_BYTES 56u
#define INKTAG_FINDMY_PUBLIC_SLOT_SECONDS 900u
#define INKTAG_FINDMY_PUBLIC_NONCE_BYTES 8u
#define INKTAG_FINDMY_PUBLIC_REPLACE_STAGE_BYTES 113u

/* The BASIC refusal handler only takes an opaque pointer. */
typedef struct inktag_findmy_public_owner_stage inktag_findmy_public_owner_stage_t;

#endif
