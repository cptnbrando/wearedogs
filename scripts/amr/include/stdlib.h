/* The little of <stdlib.h> the AMR codec uses. Defined in ../libc.c. */
#ifndef AMR_SHIM_STDLIB_H
#define AMR_SHIM_STDLIB_H

#include <stddef.h>

void *malloc(size_t size);
void free(void *ptr);

#endif
