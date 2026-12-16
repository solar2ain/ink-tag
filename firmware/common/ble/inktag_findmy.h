#ifndef INKTAG_FINDMY_H
#define INKTAG_FINDMY_H

#include <stdbool.h>
#include <stdint.h>

#define INKTAG_FINDMY_PUBLIC_KEY_BYTES 28u
#define INKTAG_FINDMY_CONFIG_VERSION 1u
#define INKTAG_FINDMY_ADV_INTERVAL_UNITS 0x0320u

typedef struct {
    bool enabled;
    uint8_t mode;
} inktag_findmy_config_t;

#endif
